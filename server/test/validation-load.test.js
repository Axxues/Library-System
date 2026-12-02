// Pure parts of the concurrency harness: outcome classification, percentiles, invariants.
const test = require('node:test');
const assert = require('node:assert');
const { classify, percentile, checkInvariants } = require('../scripts/validation/load');

test('classify maps responses to outcome classes', () => {
  assert.strictEqual(classify(200, {}), 'ok');
  assert.strictEqual(classify(400, { error: 'copy already borrowed' }), 'business-reject');
  assert.strictEqual(classify(404, {}), 'business-reject');
  assert.strictEqual(classify(429, {}), 'rate-limited');
  assert.strictEqual(classify(503, { error: 'server busy, try again' }), 'backpressure');
  assert.strictEqual(classify(503, { error: 'boom' }), 'defect');
  assert.strictEqual(classify(500, { error: 'request failed' }), 'defect');
  assert.strictEqual(classify(0, { error: 'timeout' }), 'defect');
});

test('percentile uses nearest rank', () => {
  assert.strictEqual(percentile([1, 2, 3, 4, 5], 50), 3);
  assert.strictEqual(percentile([1, 2, 3, 4, 5], 95), 5);
  assert.strictEqual(percentile([], 95), 0);
});

function stubPool(rowsByKey) {
  return {
    query: async (sql) => {
      const key = Object.keys(rowsByKey).find((k) => sql.includes(k));
      return [key ? rowsByKey[key] : []];
    },
  };
}

test('checkInvariants is clean when every query returns no rows', async () => {
  const r = await checkInvariants(stubPool({}), { borrowLimit: 3 });
  assert.deepStrictEqual(r, { staleBorrowed: [], staleAvailable: [], duplicateOpenLoans: [], overLimit: [] });
});

test('checkInvariants flags each category independently', async () => {
  const r = await checkInvariants(stubPool({
    "c.status='Borrowed' AND l.id IS NULL": [{ id: 1 }],
    "c.status='Available'": [{ id: 2 }],
    'GROUP BY copyId': [{ copyId: 3, n: 2 }],
    'GROUP BY patronId': [{ patronId: 4, n: 4 }],
  }), { borrowLimit: 3 });
  assert.strictEqual(r.staleBorrowed.length, 1);
  assert.strictEqual(r.staleAvailable.length, 1);
  assert.strictEqual(r.duplicateOpenLoans.length, 1);
  assert.strictEqual(r.overLimit.length, 1);
});

const { classifyStrict, summarize } = require('../scripts/validation/load');

test('classifyStrict flags every unexpected 4xx so a hidden bug cannot pass as a business rule', () => {
  assert.strictEqual(classifyStrict(400, { error: 'request failed' }), 'defect');
  assert.strictEqual(classifyStrict(401, { error: 'login required' }), 'defect');
  assert.strictEqual(classifyStrict(404, { error: 'unknown patron' }), 'defect');
  assert.strictEqual(classifyStrict(400, { error: 'copy already borrowed' }, ['copy already borrowed']), 'business-reject');
  assert.strictEqual(classifyStrict(429, {}), 'rate-limited');
  assert.strictEqual(classifyStrict(503, { error: 'server busy, try again' }), 'backpressure');
  assert.strictEqual(classifyStrict(200, {}), 'ok');
});

test('summarize computes latency percentiles over successful requests only and reports the shed rate', () => {
  const samples = { checkout: [
    { ms: 100, cls: 'ok' }, { ms: 200, cls: 'ok' }, { ms: 300, cls: 'ok' },
    ...Array.from({ length: 7 }, () => ({ ms: 1, cls: 'backpressure' })),
  ] };
  const e = summarize(samples).checkout;
  assert.strictEqual(e.p50, 200);
  assert.strictEqual(e.okRate, 0.3);
  assert.strictEqual(e.shedRate, 0.7);
});

const { analyzeProbe } = require('../scripts/validation/load');

test('analyzeProbe requires stable good phases and an observable fallback in the bad phases', () => {
  const ok = analyzeProbe({ good1: [1, 2, 3], truncated: [9, 8, 7], empty: [9, 8, 7], good2: [1, 2, 3] });
  assert.deepStrictEqual([ok.goodStable, ok.fallbackObserved, ok.ok], [true, true, true]);
  const unstable = analyzeProbe({ good1: [1, 2, 3], truncated: [9], good2: [4, 5, 6] });
  assert.strictEqual(unstable.goodStable, false);
  const unnoticed = analyzeProbe({ good1: [1, 2, 3], truncated: [1, 2, 3], empty: [1, 2, 3], good2: [1, 2, 3] });
  assert.strictEqual(unnoticed.fallbackObserved, false);
  assert.strictEqual(unnoticed.ok, false);
  assert.strictEqual(analyzeProbe({ good1: [1], bad: null, good2: [1] }).ok, false);
});
