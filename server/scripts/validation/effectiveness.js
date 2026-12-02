'use strict';
// Offline recommender evaluation against thesis Chapter 2: chronological 80/20 split,
// deployed engine vs standalone tri-hybrid vs popularity, returning vs cold-start.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { recommendWithModel, loadModel } = require('../../ml/model');
const { recommend } = require('../../ml/recommender');
const { sessionMetrics, aggregate } = require('./metrics');
const { TMP_DIR, assertNotProdArtifact } = require('./config');

const ML_DIR = path.resolve(__dirname, '..', '..', '..', 'ml');
const KS = [3, 5, 10];
const RANKERS = ['deployed', 'trihybrid', 'popularity'];
const RULES = ['strict', 'thesis'];
const COHORTS = ['all', 'returning', 'coldStart'];

const time = (l) => new Date(l.checkoutAt).getTime();

function splitChronological(loans, ratio = 0.8) {
  const ordered = [...loans].sort((a, b) => time(a) - time(b));
  const cut = Math.round(ordered.length * ratio);
  return { train: ordered.slice(0, cut), test: ordered.slice(cut) };
}

function buildPopularity(loans) {
  const pop = {};
  for (const l of loans) pop[l.bookId] = (pop[l.bookId] || 0) + 1;
  return pop;
}

// Same pair counting as the co-borrow SQL in server/ml/features.js.
function buildCoBorrow(trainLoans, scannedBookId, patronId) {
  const byPatron = new Map();
  for (const l of trainLoans) {
    if (l.patronId === patronId) continue;
    (byPatron.get(l.patronId) || byPatron.set(l.patronId, []).get(l.patronId)).push(l);
  }
  const co = {};
  for (const loans of byPatron.values()) {
    const n1 = loans.filter((l) => l.bookId === scannedBookId).length;
    if (!n1) continue;
    for (const l2 of loans) {
      const add = n1 - (l2.bookId === scannedBookId ? 1 : 0);
      if (add > 0) co[l2.bookId] = (co[l2.bookId] || 0) + add;
    }
  }
  return co;
}

function relevantSets(heldOutBookIds, historyBooks, catalog) {
  const strict = new Set(heldOutBookIds);
  const thesis = new Set(heldOutBookIds);
  for (const h of historyBooks) {
    for (const b of catalog) {
      if ((h.author != null && b.author === h.author) || (h.genre != null && b.genre === h.genre)) thesis.add(b.id);
    }
  }
  return { strict, thesis };
}

const rankers = {
  deployed: ({ patronId, scannedBookId, catalog, historyIds, model, popularity, coBorrow, k }) =>
    recommendWithModel({ patronId, scannedBookId, catalog, historyIds, model, k, coBorrow, popularity }),
  trihybrid: ({ scannedBookId, catalog, historyIds, popularity, coBorrow, k }) =>
    recommend(historyIds, catalog.find((b) => b.id === scannedBookId) || null, catalog, coBorrow, popularity, k),
  popularity: ({ catalog, historyIds, popularity, k }) => {
    const skip = new Set(historyIds);
    return catalog.filter((b) => !skip.has(b.id))
      .sort((a, b) => (popularity[b.id] || 0) - (popularity[a.id] || 0) || a.id - b.id)
      .slice(0, k).map((b) => b.id);
  },
};

function runPython(args, cwd) {
  return new Promise((resolve, reject) => {
    let out = '';
    const child = spawn('python', args, { cwd, windowsHide: true });
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(`python ${args[0]} exited ${code}: ${out.slice(-800)}`))));
  });
}

// --real only makes the production loader accept the artifact; reports still say synthetic.
async function trainModelFile(data, outPath) {
  assertNotProdArtifact(outPath);
  fs.mkdirSync(TMP_DIR, { recursive: true });
  const input = path.join(TMP_DIR, `train-input-${path.basename(outPath)}`);
  fs.writeFileSync(input, JSON.stringify(data));
  await runPython([path.join(ML_DIR, 'train.py'), '--input', input, '--output', outPath, '--real'], ML_DIR);
  return loadModel(outPath, { warn: false });
}

async function evaluateEffectiveness({ data, ratio = 0.8, ks = KS, trainModel = trainModelFile } = {}) {
  const { train, test: held } = splitChronological(data.loans, ratio);
  const model = await trainModel({ ...data, loans: train }, path.join(TMP_DIR, 'model-eval.json'));
  const catalog = data.books;
  const popularity = buildPopularity(train);
  const bookById = new Map(catalog.map((b) => [b.id, b]));

  const trainBy = new Map();
  for (const l of train) (trainBy.get(l.patronId) || trainBy.set(l.patronId, []).get(l.patronId)).push(l);
  const heldBy = new Map();
  for (const l of held) (heldBy.get(l.patronId) || heldBy.set(l.patronId, []).get(l.patronId)).push(l.bookId);

  const sessions = {};
  for (const c of COHORTS) {
    sessions[c] = {};
    for (const r of RULES) { sessions[c][r] = {}; for (const k of RANKERS) sessions[c][r][k] = []; }
  }
  const counts = { all: 0, returning: 0, coldStart: 0 };

  for (const [patronId, heldIds] of heldBy) {
    const history = trainBy.get(patronId) || [];
    const historyIds = [...new Set(history.map((l) => l.bookId))];
    const last = history.length ? history[history.length - 1].bookId : null;
    const cohorts = history.length ? ['all', 'returning'] : ['all', 'coldStart'];
    const ctx = {
      patronId, scannedBookId: last, catalog, historyIds, model, popularity, k: 10,
      coBorrow: last == null ? {} : buildCoBorrow(train, last, patronId),
    };
    const rel = relevantSets(heldIds, historyIds.map((id) => bookById.get(id)).filter(Boolean), catalog);
    for (const name of RANKERS) {
      const ranking = rankers[name](ctx);
      for (const rule of RULES) {
        const m = sessionMetrics(ranking, rel[rule], ks);
        for (const c of cohorts) sessions[c][rule][name].push(m);
      }
    }
    for (const c of cohorts) counts[c] += 1;
  }

  const results = {};
  for (const c of COHORTS) {
    results[c] = {};
    for (const r of RULES) {
      results[c][r] = {};
      for (const name of RANKERS) results[c][r][name] = aggregate(sessions[c][r][name], ks);
    }
  }
  return { meta: { trainLoans: train.length, testLoans: held.length, sessions: counts }, results };
}

module.exports = {
  splitChronological, buildPopularity, buildCoBorrow, relevantSets, rankers,
  trainModelFile, evaluateEffectiveness, runPython, ML_DIR,
};
