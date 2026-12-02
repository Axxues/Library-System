// Pure part of the latency benchmark: summary statistics for paired trials.
const test = require('node:test');
const assert = require('node:assert');
const { summarizeTrials } = require('../scripts/validation/bench-latency');

test('summarizeTrials reports means, LRR, band and significance for a clear speedup', () => {
  const s = summarizeTrials([200, 210, 190, 205, 215], [100, 110, 90, 105, 115]);
  assert.strictEqual(s.n, 5);
  assert.strictEqual(s.meanDecoupled, 204);
  assert.strictEqual(s.meanSingle, 104);
  assert.ok(Math.abs(s.lrr - (100 / 204) * 100) < 1e-9);
  assert.strictEqual(s.band, 'High');
  assert.strictEqual(s.significant, true);
});

test('identical timings give LRR 0, Negligible, p=1 and no NaN', () => {
  const s = summarizeTrials([5, 6, 7], [5, 6, 7]);
  assert.strictEqual(s.lrr, 0);
  assert.strictEqual(s.band, 'Negligible');
  assert.strictEqual(s.p, 1);
  assert.strictEqual(s.significant, false);
});
