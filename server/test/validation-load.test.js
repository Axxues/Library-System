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
