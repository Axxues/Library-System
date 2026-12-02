// Formula checks for LRR, paired t-test and the Likert statistics.
const test = require('node:test');
const assert = require('node:assert');
const s = require('../scripts/validation/stats');

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) < tol, `${msg}: ${a} vs ${b}`);

test('lrr is the percent saved relative to the decoupled mean', () => {
  assert.strictEqual(s.lrr(200, 100), 50);
});

test('lrrBand thresholds 40 / 20 / 5 with the lower-bound rule for gaps', () => {
  const cases = [[40, 'High'], [39.95, 'Moderate'], [20, 'Moderate'], [19.95, 'Marginal'], [5, 'Marginal'], [4.99, 'Negligible']];
  for (const [pct, label] of cases) assert.strictEqual(s.lrrBand(pct), label, String(pct));
});

test('pairedTTest matches scipy on a 5-pair fixture', () => {
  const r = s.pairedTTest([10, 12, 9, 11, 13], [8, 11, 8, 10, 10]);
  assert.strictEqual(r.n, 5);
  near(r.meanDiff, 1.6, 1e-12, 'meanDiff');
  near(r.t, 4.0, 1e-9, 't');
  assert.strictEqual(r.df, 4);
  near(r.p, 0.016130089900092546, 1e-9, 'p');
});

test('studentTTwoTailedP matches scipy at df=99', () => {
  near(s.studentTTwoTailedP(2.0, 99), 0.048239693372632945, 1e-9, 't=2');
  assert.strictEqual(s.studentTTwoTailedP(0, 99), 1);
  assert.ok(s.studentTTwoTailedP(10, 99) < 1e-15);
});

test('pairedTTest of identical samples gives t=0, p=1 without NaN', () => {
  const r = s.pairedTTest([1, 2, 3], [1, 2, 3]);
  assert.strictEqual(r.t, 0);
  assert.strictEqual(r.p, 1);
});

test('weightedMean and sampleSd (N-1) for N=3', () => {
  const f = { 5: 1, 4: 2, 3: 0, 2: 0, 1: 0 };
  near(s.weightedMean(f), 13 / 3, 1e-12, 'wm');
  near(s.sampleSd(f), 0.57735, 1e-5, 'sd');
});

test('weightedMean and sampleSd (N-1) for N=50', () => {
  const f = { 5: 20, 4: 18, 3: 8, 2: 3, 1: 1 };
  near(s.weightedMean(f), 4.06, 1e-12, 'wm');
  near(s.sampleSd(f), 0.9982, 1e-4, 'sd');
});

test('likertBand uses the 4.21/3.41/2.61/1.81 scale after rounding to 2 dp', () => {
  const cases = [
    [4.21, 5, 'Highest Acceptance'], [4.204, 4, 'High Acceptance'], [4.206, 5, 'Highest Acceptance'],
    [3.41, 4, 'High Acceptance'], [3.40, 3, 'Moderate Acceptance'], [2.61, 3, 'Moderate Acceptance'],
    [2.60, 2, 'Low Acceptance'], [1.81, 2, 'Low Acceptance'], [1.80, 1, 'Lowest Acceptance'],
  ];
  for (const [mean, weight, level] of cases) {
    const b = s.likertBand(mean);
    assert.strictEqual(b.weight, weight, String(mean));
    assert.strictEqual(b.level, level, String(mean));
  }
});

test('a NaN t statistic gives NaN p (not "significant"); a single pair does not throw', () => {
  assert.ok(Number.isNaN(s.studentTTwoTailedP(NaN, 5)));
  const r = s.pairedTTest([5], [3]);
  assert.strictEqual(r.n, 1);
  assert.ok(Number.isNaN(r.p));
});
