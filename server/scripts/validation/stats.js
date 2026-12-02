'use strict';
// Thesis Chapter 2 inferential/descriptive statistics: LRR, paired t-test, Likert WM/SD.

const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

function lrr(meanDecoupled, meanSingle) {
  return ((meanDecoupled - meanSingle) / meanDecoupled) * 100;
}

// Thesis: >=40 High, 20.0-39.9 Moderate, 5.0-19.9 Marginal, <5 Negligible (lower-bound rule).
function lrrBand(pct) {
  if (pct >= 40) return 'High';
  if (pct >= 20) return 'Moderate';
  if (pct >= 5) return 'Marginal';
  return 'Negligible';
}

function lnGamma(x) {
  const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
    1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lnGamma(1 - x);
  x -= 1;
  let a = c[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

function betaContinuedFraction(a, b, x) {
  const TINY = 1e-300;
  let c = 1;
  let d = 1 - ((a + b) * x) / (a + 1);
  if (Math.abs(d) < TINY) d = TINY;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 500; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((a + m2 - 1) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c; if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + m2 + 1));
    d = 1 + aa * d; if (Math.abs(d) < TINY) d = TINY;
    c = 1 + aa / c; if (Math.abs(c) < TINY) c = TINY;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-16) break;
  }
  return h;
}

// Regularized incomplete beta I_x(a, b).
function regIncompleteBeta(x, a, b) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const front = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2)
    ? (front * betaContinuedFraction(a, b, x)) / a
    : 1 - (front * betaContinuedFraction(b, a, 1 - x)) / b;
}

// Two-tailed p for Student's t: I_{df/(df+t^2)}(df/2, 1/2).
function studentTTwoTailedP(t, df) {
  if (Number.isNaN(t) || !(df >= 1)) return NaN;
  if (!Number.isFinite(t)) return 0;
  return regIncompleteBeta(df / (df + t * t), df / 2, 0.5);
}

// d = first - second; sd is the sample standard deviation (N-1) of the differences.
function pairedTTest(first, second) {
  const n = first.length;
  const diffs = first.map((v, i) => v - second[i]);
  const meanDiff = mean(diffs);
  const sd = n > 1 ? Math.sqrt(diffs.reduce((s, d) => s + (d - meanDiff) ** 2, 0) / (n - 1)) : 0;
  const df = n - 1;
  let t;
  if (df < 1) t = NaN;
  else if (sd === 0) t = meanDiff === 0 ? 0 : Math.sign(meanDiff) * Infinity;
  else t = meanDiff / (sd / Math.sqrt(n));
  return { n, meanDiff, sd, t, df, p: studentTTwoTailedP(t, df) };
}

const WEIGHTS = [1, 2, 3, 4, 5];

function weightedMean(freq) {
  const total = WEIGHTS.reduce((s, w) => s + (freq[w] || 0), 0);
  return WEIGHTS.reduce((s, w) => s + (freq[w] || 0) * w, 0) / total;
}

function sampleSd(freq) {
  const total = WEIGHTS.reduce((s, w) => s + (freq[w] || 0), 0);
  if (total < 2) return 0;
  const wm = weightedMean(freq);
  return Math.sqrt(WEIGHTS.reduce((s, w) => s + (freq[w] || 0) * (w - wm) ** 2, 0) / (total - 1));
}

// Means are reported to two decimals in the thesis, so classify the rounded value.
function likertBand(rawMean) {
  const m = Math.round(rawMean * 100) / 100;
  if (m >= 4.21) return { weight: 5, verbal: 'Strongly Agree', level: 'Highest Acceptance' };
  if (m >= 3.41) return { weight: 4, verbal: 'Agree', level: 'High Acceptance' };
  if (m >= 2.61) return { weight: 3, verbal: 'Neutral', level: 'Moderate Acceptance' };
  if (m >= 1.81) return { weight: 2, verbal: 'Disagree', level: 'Low Acceptance' };
  return { weight: 1, verbal: 'Strongly Disagree', level: 'Lowest Acceptance' };
}

module.exports = {
  mean, lrr, lrrBand, studentTTwoTailedP, pairedTTest, weightedMean, sampleSd, likertBand,
};
