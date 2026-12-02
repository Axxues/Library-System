'use strict';
// Background retraining: checks whether enough new loans have accumulated,
// then exports the training data and runs the offline Python trainer as a
// child process. The request path only schedules this; it never waits on it.
const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { MODEL_PATH, loadModel } = require('./model');

const SERVER_ROOT = path.resolve(__dirname, '..');
const TRAIN_SCRIPT = path.resolve(SERVER_ROOT, '..', 'ml', 'train.py');
const TRAINING_DATA = path.resolve(SERVER_ROOT, '..', 'ml', 'data', 'training.json');
const TRAIN_TIMEOUT_MS = 10 * 60 * 1000;

// A hosting platform's free tier has no Python and an ephemeral disk, so the
// in-process trainer cannot work there. Probe once at boot and stay quiet
// instead of failing every six hours for the life of the service. Cloud
// deployments train through the GitHub Actions workflow instead.
function trainerAvailability(env = process.env) {
  if (env.ML_AUTO_TRAIN === '0') return { available: false, reason: 'disabled' };
  if (!fs.existsSync(TRAIN_SCRIPT)) return { available: false, reason: 'trainer-missing' };
  const exe = env.ML_PYTHON || 'python';
  // Cheap check only: importing numpy/implicit costs seconds and this runs on
  // the cold-start path. A missing dependency is caught on the first attempt.
  const probe = spawnSync(exe, ['--version'], { stdio: 'ignore', timeout: 15000, windowsHide: true });
  if (probe.error) {
    return { available: false, reason: 'python-missing', detail: probe.error.code || probe.error.message };
  }
  return { available: true, reason: 'ready', python: exe };
}

// Spawn errors that will not fix themselves by retrying.
const PERMANENT_SPAWN_ERRORS = new Set(['ENOENT', 'EACCES', 'EPERM']);

const DEFAULTS = Object.freeze({
  minTotalLoans: 20,
  minPatrons: 3,
  minBooks: 5,
  minNewLoans: 10,
  cooldownMs: 6 * 60 * 60 * 1000,
  maxAgeMs: 24 * 60 * 60 * 1000,
});

// Pure decision function so the thresholds can be exercised without a DB.
function evaluateTraining({
  now = Date.now(),
  trainedAt = null,
  totalLoans = 0,
  patrons = 0,
  books = 0,
  newLoans = 0,
  lastAttemptAt = null,
  minTotalLoans = DEFAULTS.minTotalLoans,
  minPatrons = DEFAULTS.minPatrons,
  minBooks = DEFAULTS.minBooks,
  minNewLoans = DEFAULTS.minNewLoans,
  cooldownMs = DEFAULTS.cooldownMs,
  maxAgeMs = DEFAULTS.maxAgeMs,
} = {}) {
  if (totalLoans < minTotalLoans) return { due: false, reason: 'insufficient-loans' };
  if (patrons < minPatrons) return { due: false, reason: 'insufficient-patrons' };
  if (books < minBooks) return { due: false, reason: 'insufficient-books' };
  if (lastAttemptAt !== null && now - lastAttemptAt < cooldownMs) return { due: false, reason: 'cooldown' };
  if (!Number.isFinite(trainedAt)) return { due: true, reason: 'no-model' };
  if (newLoans < minNewLoans) return { due: false, reason: 'not-enough-new-loans' };
  if (now - trainedAt > maxAgeMs) return { due: true, reason: 'stale-model' };
  return { due: true, reason: 'new-loans' };
}

// A synthetic or unreadable artifact counts as no model: the server is
// already serving baseline recommendations, so training is worth attempting.
function artifactTrainedAt(filePath = MODEL_PATH) {
  // Use the same loader the API serves from, so a corrupt or synthetic
  // artifact is treated as no model rather than as a fresh model.
  const model = loadModel(filePath, { warn: false });
  if (!model) return null;
  const trained = Date.parse(model.trainedAt || '');
  return Number.isFinite(trained) ? trained : null;
}

async function loadTrainingStats() {
  const { getPool } = require('../db');
  const pool = await getPool();
  const trainedAt = artifactTrainedAt();
  const since = new Date(trainedAt === null ? 0 : trainedAt);
  const [rows] = await pool.query(
    `SELECT COUNT(*) AS total,
            COUNT(DISTINCT l.patronId) AS patrons,
            COUNT(DISTINCT c.bookId) AS books,
            COALESCE(SUM(l.returnAt > ?), 0) AS fresh
       FROM Loans l
       JOIN BookCopies c ON c.id = l.copyId
      WHERE l.returnAt IS NOT NULL`,
    [since]
  );
  const row = rows[0] || {};
  return {
    totalLoans: Number(row.total) || 0,
    patrons: Number(row.patrons) || 0,
    books: Number(row.books) || 0,
    newLoans: Number(row.fresh) || 0,
  };
}

function runTrainer() {
  return new Promise((resolve, reject) => {
    let output = '';
    const child = spawn(process.env.ML_PYTHON || 'python', [
      TRAIN_SCRIPT,
      '--input', TRAINING_DATA,
      '--output', MODEL_PATH,
      '--real',
    ], { cwd: SERVER_ROOT, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });

    const collect = (chunk) => {
      if (output.length < 8000) output += chunk.toString();
    };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);

    const timer = setTimeout(() => {
      child.kill();
      reject(new Error('trainer timed out'));
    }, TRAIN_TIMEOUT_MS);

    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(output);
      else reject(new Error(`trainer exited ${code}: ${output.trim().slice(-1000)}`));
    });
  });
}

async function defaultRunTraining() {
  const { exportTrainingData } = require('../export-training-data');
  await exportTrainingData();
  await runTrainer();
}

function createTrainingController({
  now = Date.now,
  getStats = loadTrainingStats,
  getTrainedAt = artifactTrainedAt,
  run = defaultRunTraining,
  enabled = process.env.ML_AUTO_TRAIN !== '0',
  log = console,
  thresholds = {},
} = {}) {
  let inFlight = null;
  let lastAttemptAt = null;
  let lastResult = null;
  // Set when the interpreter is missing and retrying cannot help. Without it
  // a host with no Python logs the same failure every six hours forever.
  let fatal = null;

  async function maybeRetrain({ reason = 'scheduled' } = {}) {
    if (!enabled) return { started: false, reason: 'disabled' };
    if (fatal) return { started: false, reason: 'trainer-unavailable', detail: fatal };
    if (inFlight) return { started: false, reason: 'running' };

    inFlight = (async () => {
      try {
        const trainedAt = getTrainedAt();
        const stats = await getStats();
        const decision = evaluateTraining({
          ...DEFAULTS, ...thresholds, ...stats, trainedAt, lastAttemptAt, now: now(),
        });
        if (!decision.due) return { started: false, ...decision };

        lastAttemptAt = now();
        log.log(`[ml] training started (${reason}): ${decision.reason}`);
        await run();
        lastResult = { ok: true, at: now() };
        log.log('[ml] training finished; the new artifact is served on the next request');
        return { started: true, ok: true, reason: decision.reason };
      } catch (e) {
        if (PERMANENT_SPAWN_ERRORS.has(e.code)) {
          fatal = e.code;
          log.warn(`[ml] background retraining disabled: cannot start the trainer (${e.code}). Train through the CI workflow instead.`);
        }
        lastResult = { ok: false, at: now(), error: e.message };
        log.error('[ml] training failed:', e.message);
        return { started: false, ok: false, reason: 'error', error: e.message };
      }
    })();

    try {
      return await inFlight;
    } finally {
      inFlight = null;
    }
  }

  function status() {
    return { running: inFlight !== null, lastAttemptAt, lastResult, disabled: fatal !== null, fatal };
  }

  return { maybeRetrain, status };
}

const controller = createTrainingController();

module.exports = {
  ...controller,
  createTrainingController,
  evaluateTraining,
  evaluateTrainingDefaults: DEFAULTS,
  trainerAvailability,
  loadTrainingStats,
  artifactTrainedAt,
};
