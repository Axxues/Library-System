'use strict';
// Starts a second API instance bound to the test database and test model.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { TEST_DB, TEST_PORT, TEST_BASE, MODEL_FULL, TMP_DIR, assertTestDb } = require('./config');

const SERVER_ROOT = path.resolve(__dirname, '..', '..');

async function loginOk() {
  try {
    const r = await fetch(TEST_BASE + '/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'admin123' }),
    });
    return r.status === 200;
  } catch { return false; }
}

async function startTestApi({ modelPath = MODEL_FULL, env = {} } = {}) {
  assertTestDb(TEST_DB);
  if (await loginOk()) throw new Error(`something is already listening on ${TEST_BASE}`);
  fs.mkdirSync(TMP_DIR, { recursive: true });
  const child = spawn(process.execPath, ['index.js'], {
    cwd: SERVER_ROOT,
    env: {
      ...process.env,
      DB_NAME: TEST_DB,
      DB_USER: require('../db-admin').adminConfig().user,
      DB_PASSWORD: require('../db-admin').adminConfig().password,
      PORT: String(TEST_PORT),
      ML_AUTO_TRAIN: '0',
      ML_MODEL_PATH: modelPath,
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });

  const stop = () => new Promise((resolve) => {
    if (child.exitCode !== null) return resolve();
    child.once('exit', () => resolve());
    child.kill();
  });

  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error('test API exited:\n' + log);
    if (await loginOk()) return { child, stop, log: () => log };
    await new Promise((r) => setTimeout(r, 150));
  }
  await stop();
  throw new Error('test API did not become ready in 90s:\n' + log);
}

module.exports = { startTestApi };
