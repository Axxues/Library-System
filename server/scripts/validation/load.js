'use strict';
// Concurrency harness: outcome classification, races, mixed workload, model swaps, invariants.
const fs = require('node:fs');
const path = require('node:path');
const { request } = require('./http');

const circulationCounter = { ok: 0, retries: 0 };

// Strict variant for workloads where no business rejection is expected, or only the
// listed messages are: any other 4xx is a defect, so a bug cannot pass as a business rule.
function classifyStrict(status, body, expectedRejects = []) {
  if (status >= 200 && status < 300) return 'ok';
  if (status === 429) return 'rate-limited';
  if (status === 503 && body && body.error === 'server busy, try again') return 'backpressure';
  if ((status === 400 || status === 404) && body && expectedRejects.includes(body.error)) return 'business-reject';
  return 'defect';
}

function classify(status, body) {
  if (status >= 200 && status < 300) return 'ok';
  if (status === 400 || status === 401 || status === 404) return 'business-reject';
  if (status === 429) return 'rate-limited';
  if (status === 503 && body && body.error === 'server busy, try again') return 'backpressure';
  return 'defect';
}

function percentile(sortedAsc, p) {
  if (!sortedAsc.length) return 0;
  return sortedAsc[Math.max(0, Math.ceil((p / 100) * sortedAsc.length) - 1)];
}

async function checkInvariants(pool, { borrowLimit, enabled = true }) {
  const q = async (sql, params) => (await pool.query(sql, params))[0];
  return {
    staleBorrowed: await q("SELECT c.id, c.copyCode FROM BookCopies c LEFT JOIN Loans l ON l.copyId=c.id AND l.returnAt IS NULL WHERE c.status='Borrowed' AND l.id IS NULL"),
    staleAvailable: await q("SELECT c.id, c.copyCode FROM BookCopies c JOIN Loans l ON l.copyId=c.id AND l.returnAt IS NULL WHERE c.status='Available'"),
    duplicateOpenLoans: await q('SELECT copyId, COUNT(*) AS n FROM Loans WHERE returnAt IS NULL GROUP BY copyId HAVING n > 1'),
    overLimit: enabled ? await q('SELECT patronId, COUNT(*) AS n FROM Loans WHERE returnAt IS NULL GROUP BY patronId HAVING n > ?', [borrowLimit]) : [],
  };
}

async function circ(base, token, patronCode, copyCode, action) {
  const r = await request(base, '/api/circulation', { method: 'POST', token, body: { patronCode, copyCode, action } });
  if (r.status === 200) circulationCounter.ok += 1;
  return r;
}

// A staff member whose return is answered 503 retries; the copy must not be left stuck.
async function returnCopy(base, token, patronCode, copyCode) {
  let r;
  for (let attempt = 1; attempt <= 80; attempt++) {
    r = await circ(base, token, patronCode, copyCode, 'return');
    if (classify(r.status, r.body) !== 'backpressure') return r;
    circulationCounter.retries += 1;
    await new Promise((resolve) => setTimeout(resolve, Math.min(40 * attempt, 400)));
  }
  return r;
}

function tally(results) {
  const outcomes = {};
  for (const r of results) {
    const key = r.status === 200 ? 'ok' : `${r.status}:${(r.body && r.body.error) || ''}`;
    outcomes[key] = (outcomes[key] || 0) + 1;
  }
  return outcomes;
}

// Race participants retry on 503: back-pressure is not a verdict, so each one keeps going
// until the server gives a definitive answer (success or a business rule).
async function checkoutDefinitive(base, token, patronCode, copyCode) {
  let r;
  for (let attempt = 1; attempt <= 40; attempt++) {
    r = await circ(base, token, patronCode, copyCode, 'checkout');
    if (classify(r.status, r.body) !== 'backpressure') return r;
    circulationCounter.retries += 1;
    await new Promise((resolve) => setTimeout(resolve, 30 + Math.random() * 60 * attempt));
  }
  return r;
}

async function sameCopyRace({ base, token, patronCodes, copyCode }) {
  const results = await Promise.all(patronCodes.map((code) => checkoutDefinitive(base, token, code, copyCode)));
  const winners = patronCodes.filter((_, i) => results[i].status === 200);
  for (const code of winners) await returnCopy(base, token, code, copyCode);
  return { successes: winners.length, outcomes: tally(results), defects: results.filter((r) => classify(r.status, r.body) === 'defect').length };
}

async function limitRace({ base, token, patronCode, copyCodes }) {
  const results = await Promise.all(copyCodes.map((c) => checkoutDefinitive(base, token, patronCode, c)));
  const won = copyCodes.filter((_, i) => results[i].status === 200);
  for (const c of won) await returnCopy(base, token, patronCode, c);
  return { successes: won.length, outcomes: tally(results), defects: results.filter((r) => classify(r.status, r.body) === 'defect').length };
}

function validRecs(recs) {
  if (!Array.isArray(recs) || recs.length > 5) return false;
  const ids = recs.map((r) => r && r.id);
  return ids.every((id) => Number.isInteger(id)) && new Set(ids).size === ids.length;
}

// Latency percentiles are taken over successful requests only: instant 503/429 answers would
// otherwise make the system look faster as load rises. Shed traffic is reported separately.
function summarize(samples) {
  const perEndpoint = {};
  for (const [name, list] of Object.entries(samples)) {
    const ms = list.filter((s) => s.cls === 'ok').map((s) => s.ms).sort((a, b) => a - b);
    const byClass = {};
    const byStatus = {};
    for (const s of list) { byClass[s.cls] = (byClass[s.cls] || 0) + 1; if (s.code) byStatus[s.code] = (byStatus[s.code] || 0) + 1; }
    const n = list.length || 1;
    perEndpoint[name] = {
      count: list.length, byClass, byStatus,
      okRate: (byClass.ok || 0) / n, shedRate: (byClass.backpressure || 0) / n,
      p50: percentile(ms, 50), p95: percentile(ms, 95), p99: percentile(ms, 99),
    };
  }
  return perEndpoint;
}

const HOT_COPIES = 5;
const HOT_PATRONS = ['P-1251', 'P-1252', 'P-1253'];
const CONTENTION_REJECTS = ['copy already borrowed', 'borrowing limit reached'];

async function mixedWorkload({ base, token, vus, durationMs, patronCodes, copyCodes }) {
  const samples = {};
  const defectSamples = [];
  const successes = { checkout: 0, return: 0 };
  const hotCopies = copyCodes.slice(copyCodes.length - HOT_COPIES);
  const record = (name, r, { valid = true, expected = [] } = {}) => {
    let cls = classifyStrict(r.status, r.body, expected);
    if (cls === 'ok' && !valid) cls = 'defect';
    (samples[name] || (samples[name] = [])).push({ ms: r.ms, cls, code: String(r.status) + ':' + ((r.body && r.body.error) || '') });
    if (cls === 'defect' && defectSamples.length < 8) defectSamples.push({ name, status: r.status, body: r.body });
    return cls;
  };
  const cycle = async (name, patron, copy, expected) => {
    const co = await circ(base, token, patron, copy, 'checkout');
    const cls = record(name, co, { valid: co.status !== 200 || validRecs(co.body.recommendations), expected });
    if (cls === 'ok') {
      successes.checkout += 1;
      const back = await returnCopy(base, token, patron, copy);
      if (record('return', back, { valid: back.status !== 200 || validRecs(back.body.recommendations) }) === 'ok') successes.return += 1;
    }
  };
  const deadline = Date.now() + durationMs;
  const vu = async (i) => {
    const patron = patronCodes[i % patronCodes.length];
    const copy = copyCodes[i % (copyCodes.length - HOT_COPIES)];
    let n = 0;
    while (Date.now() < deadline) {
      n += 1;
      const op = n % 10;
      if (op < 4) {
        await cycle('checkout', patron, copy, []);
      } else if (op === 4) {
        // Contention: everyone fights over a few hot copies, or hammers a few hot patrons.
        if (i % 2 === 0) await cycle('hot-copy', patron, hotCopies[(i + n) % HOT_COPIES], CONTENTION_REJECTS);
        else await cycle('hot-patron', HOT_PATRONS[i % HOT_PATRONS.length], copy, CONTENTION_REJECTS);
      } else if (op === 5) {
        const r = await request(base, `/api/patrons/${patron}/recommendations`);
        record('kiosk-recs', r, { valid: r.status !== 200 || validRecs(r.body.recommendations) });
      } else if (op === 6 || op === 7) {
        record('catalog-public', await request(base, '/api/catalog/public'));
      } else if (op === 8) {
        record('catalog', await request(base, '/api/catalog', { token }));
      } else {
        record('loans', await request(base, '/api/loans', { token }));
      }
    }
  };
  await Promise.all(Array.from({ length: vus }, (_, i) => vu(i)));
  return { perEndpoint: summarize(samples), successes, defectSamples };
}

async function loginStorm({ base, n }) {
  const results = await Promise.all(Array.from({ length: n }, () =>
    request(base, '/api/auth/login', { method: 'POST', body: { username: 'admin', password: 'admin123' } })));
  const byStatus = {};
  for (const r of results) byStatus[r.status] = (byStatus[r.status] || 0) + 1;
  const limited = results.find((r) => r.status === 429);
  return {
    byStatus,
    retryAfterSeen: limited ? limited.headers.get('retry-after') !== null : null,
    // 503 'server busy' is designed back-pressure (pool queue limit), not a defect.
    defects: results.filter((r) => !['ok', 'rate-limited', 'backpressure'].includes(classify(r.status, r.body))).length,
  };
}

function atomicWrite(file, content) {
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, content);
  fs.renameSync(tmp, file);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));


const BAD_ARTIFACTS = {
  truncated: (good) => good.slice(0, 120),
  empty: () => '',
  synthetic: (good) => JSON.stringify({ ...JSON.parse(good), synthetic: true }),
  nullVector: (good) => { const m = JSON.parse(good); m.userVectors[0] = [null]; return JSON.stringify(m); },
  mismatchedDims: (good) => { const m = JSON.parse(good); m.itemVectors.pop(); return JSON.stringify(m); },
};

// Pure: did the good artifact serve stable results, and did each bad one visibly fall back?
function analyzeProbe(phases) {
  const good1 = JSON.stringify(phases.good1);
  const goodStable = good1 === JSON.stringify(phases.good2);
  const bad = Object.entries(phases).filter(([k]) => k !== 'good1' && k !== 'good2').map(([, v]) => v);
  const fallbackObserved = bad.some((v) => Array.isArray(v) && JSON.stringify(v) !== good1);
  const allValid = bad.every((v) => Array.isArray(v));
  return { goodStable, fallbackObserved, allValid, ok: goodStable && fallbackObserved && allValid };
}

// Quiescent probe (no concurrent writes, so recommendations are deterministic): swap in each
// bad artifact and read the kiosk recommendations for one patron.
async function modelSwapProbe({ base, modelPath, goodArtifactPath, probePatron = 'P-1001' }) {
  const { assertNotProdArtifact } = require('./config');
  assertNotProdArtifact(modelPath);
  const original = fs.existsSync(modelPath) ? fs.readFileSync(modelPath) : null;
  const good = fs.readFileSync(goodArtifactPath, 'utf8');
  const read = async () => {
    await sleep(80); // let the mtime change and the server notice
    const r = await request(base, `/api/patrons/${probePatron}/recommendations`);
    return r.status === 200 ? r.body.recommendations.map((x) => x.id) : null;
  };
  const phases = {};
  try {
    atomicWrite(modelPath, good);
    phases.good1 = await read();
    for (const [name, make] of Object.entries(BAD_ARTIFACTS)) { fs.writeFileSync(modelPath, make(good)); phases[name] = await read(); }
    atomicWrite(modelPath, good);
    phases.good2 = await read();
  } finally {
    if (original) atomicWrite(modelPath, original); else fs.rmSync(modelPath, { force: true });
  }
  return { phases, ...analyzeProbe(phases) };
}

async function modelSwap({ base, token, modelPath, goodArtifactPath, durationMs, patronCodes, copyCodes, vus = 8 }) {
  const { assertNotProdArtifact } = require('./config');
  assertNotProdArtifact(modelPath);
  const original = fs.existsSync(modelPath) ? fs.readFileSync(modelPath) : null;
  const good = fs.readFileSync(goodArtifactPath, 'utf8');
  const samples = [];
  const deadline = Date.now() + durationMs;
  const vu = async (i) => {
    const patron = patronCodes[i % patronCodes.length];
    const copy = copyCodes[i % copyCodes.length];
    while (Date.now() < deadline) {
      const co = await circ(base, token, patron, copy, 'checkout');
      const cls = classifyStrict(co.status, co.body);
      samples.push(cls === 'ok' && !validRecs(co.body.recommendations) ? 'defect' : cls);
      if (co.status === 200) await returnCopy(base, token, patron, copy);
    }
  };
  const swapper = (async () => {
    const variants = Object.values(BAD_ARTIFACTS);
    const step = durationMs / (variants.length + 2);
    await sleep(step);
    atomicWrite(modelPath, good);
    for (const make of variants) { await sleep(step); fs.writeFileSync(modelPath, make(good)); }
    await sleep(step);
    atomicWrite(modelPath, good);
  })();
  try {
    await Promise.all([swapper, ...Array.from({ length: vus }, (_, i) => vu(i))]);
  } finally {
    if (original) atomicWrite(modelPath, original); else fs.rmSync(modelPath, { force: true });
  }
  const byClass = {};
  for (const c of samples) byClass[c] = (byClass[c] || 0) + 1;
  return { requests: samples.length, byClass, defects: byClass.defect || 0, vus };
}

module.exports = {
  classify, classifyStrict, percentile, summarize, analyzeProbe, checkInvariants, sameCopyRace, limitRace, mixedWorkload,
  loginStorm, modelSwap, modelSwapProbe, circulationCounter, HOT_PATRONS,
};
