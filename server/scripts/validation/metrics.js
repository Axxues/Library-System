'use strict';
// Thesis Chapter 2 retrieval metrics: Precision@K, Recall@K, MRR (reciprocal rank).
// Independent of ml/evaluate.py so the two implementations can cross-check.

function hitsInTopK(ranking, relevant, k) {
  let hits = 0;
  for (const id of ranking.slice(0, k)) if (relevant.has(id)) hits += 1;
  return hits;
}

// The denominator is always K, as in the thesis formula, even for shorter lists.
function precisionAtK(ranking, relevant, k) {
  return hitsInTopK(ranking, relevant, k) / k;
}

function recallAtK(ranking, relevant, k) {
  return relevant.size === 0 ? 0 : hitsInTopK(ranking, relevant, k) / relevant.size;
}

function reciprocalRankAtK(ranking, relevant, k) {
  const top = ranking.slice(0, k);
  for (let i = 0; i < top.length; i++) if (relevant.has(top[i])) return 1 / (i + 1);
  return 0;
}

function sessionMetrics(ranking, relevant, ks = [3, 5, 10]) {
  const out = {};
  for (const k of ks) {
    out[k] = {
      precision: precisionAtK(ranking, relevant, k),
      recall: recallAtK(ranking, relevant, k),
      mrr: reciprocalRankAtK(ranking, relevant, k),
    };
  }
  return out;
}

function aggregate(sessions, ks = [3, 5, 10]) {
  const out = { precision: {}, recall: {}, mrr: {} };
  for (const metric of Object.keys(out)) {
    for (const k of ks) {
      out[metric][k] = sessions.length
        ? sessions.reduce((sum, s) => sum + s[k][metric], 0) / sessions.length
        : 0;
    }
  }
  return out;
}

// Thesis bands: 0.70-1.00, 0.50-0.69, 0.30-0.49, below 0.30. The printed ranges leave
// gaps (e.g. 0.695); a score belongs to the band whose lower bound it reaches.
function band(metric, score) {
  if (score >= 0.7) return 'Optimal';
  if (score >= 0.5) return 'Acceptable';
  if (score >= 0.3) return 'Moderate';
  return metric === 'recall' ? 'Unacceptable' : 'Poor';
}

module.exports = { precisionAtK, recallAtK, reciprocalRankAtK, sessionMetrics, aggregate, band };
