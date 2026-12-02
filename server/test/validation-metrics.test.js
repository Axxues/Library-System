// Formula checks for Precision@K / Recall@K / MRR against shared hand-computed fixtures.
const test = require('node:test');
const assert = require('node:assert');
const fixtures = require('../scripts/validation/fixtures/metrics.json');
const m = require('../scripts/validation/metrics');

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} vs ${b}`);

for (const s of fixtures.sessions) {
  test(`session ${s.name}: P/R/MRR at K=3,5,10 match hand-computed values`, () => {
    const got = m.sessionMetrics(s.ranking, new Set(s.relevant), [3, 5, 10]);
    for (const k of [3, 5, 10]) {
      for (const metric of ['precision', 'recall', 'mrr']) {
        near(got[k][metric], s.expected[k][metric], `${s.name} ${metric}@${k}`);
      }
    }
  });
}

test('aggregate averages sessions A, C, D per metric and K', () => {
  const sessions = fixtures.aggregate.names.map((n) => {
    const s = fixtures.sessions.find((x) => x.name === n);
    return m.sessionMetrics(s.ranking, new Set(s.relevant), [3, 5, 10]);
  });
  const agg = m.aggregate(sessions, [3, 5, 10]);
  for (const metric of ['precision', 'recall', 'mrr']) {
    for (const k of [3, 5, 10]) near(agg[metric][k], fixtures.aggregate.expected[metric][k], `${metric}@${k}`);
  }
});

test('aggregate of no sessions is all zeros', () => {
  const agg = m.aggregate([], [3, 5, 10]);
  assert.strictEqual(agg.precision[3], 0);
  assert.strictEqual(agg.mrr[10], 0);
});

test('precision always divides by K even when the list is shorter', () => {
  near(m.precisionAtK(['a'], new Set(['a']), 10), 0.1, 'short list');
});

test('band follows thesis thresholds with the lower-bound rule for gaps', () => {
  const cases = [
    ['precision', 0.70, 'Optimal'], ['precision', 0.695, 'Acceptable'], ['precision', 0.50, 'Acceptable'],
    ['precision', 0.4999, 'Moderate'], ['precision', 0.30, 'Moderate'], ['precision', 0.2999, 'Poor'],
    ['mrr', 0.2999, 'Poor'], ['recall', 0.2999, 'Unacceptable'], ['recall', 0.30, 'Moderate'],
  ];
  for (const [metric, score, label] of cases) assert.strictEqual(m.band(metric, score), label, `${metric} ${score}`);
});
