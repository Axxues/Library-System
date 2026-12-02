'use strict';
// Latency benchmark (thesis "System Efficiency Analysis"): single-execution pipeline vs a
// decoupled multi-request flow built from existing endpoints; LRR + paired t-test.
const fs = require('node:fs');
const path = require('node:path');
const { TEST_BASE, RESULTS_DIR, BANNER } = require('./config');
const { request, login } = require('./http');
const { mean, lrr, lrrBand, pairedTTest } = require('./stats');

function summarizeTrials(decoupledMs, singleMs) {
  const t = pairedTTest(decoupledMs, singleMs);
  const meanDecoupled = mean(decoupledMs);
  const meanSingle = mean(singleMs);
  const pct = lrr(meanDecoupled, meanSingle);
  return {
    n: t.n, meanDecoupled, meanSingle, lrr: pct, band: lrrBand(pct),
    t: t.t, df: t.df, p: t.p, meanDiff: t.meanDiff, sd: t.sd, significant: t.p < 0.05,
  };
}

async function must(label, r) {
  if (r.status !== 200) throw new Error(`${label} failed: ${r.status} ${JSON.stringify(r.body)}`);
  return r;
}

async function runBench({ base = TEST_BASE, token, trials = 100, warmup = 10 } = {}) {
  const cat = await must('catalog', await request(base, '/api/catalog', { token }));
  const copies = cat.body.filter((c) => c.copyCode).map((c) => c.copyCode);
  const patrons = Array.from({ length: 20 }, (_, i) => `P-${1001 + i}`);
  const post = (patronCode, copyCode, action) => request(base, '/api/circulation', { method: 'POST', token, body: { patronCode, copyCode, action } });

  async function single(patronCode, copyCode) {
    const t0 = performance.now();
    await must('single checkout', await post(patronCode, copyCode, 'checkout'));
    const ms = performance.now() - t0;
    await must('reset return', await post(patronCode, copyCode, 'return'));
    return ms;
  }

  async function decoupled(patronCode, copyCode) {
    const steps = [];
    const t0 = performance.now();
    let s = performance.now();
    const pl = await must('patron check', await request(base, '/api/patrons', { token }));
    if (!pl.body.some((p) => p.code === patronCode)) throw new Error('patron check: code not found');
    steps.push(performance.now() - s); s = performance.now();
    const cl = await must('book verification', await request(base, '/api/catalog', { token }));
    if (!cl.body.some((c) => c.copyCode === copyCode && c.status === 'Available')) throw new Error('book verification: copy unavailable');
    steps.push(performance.now() - s); s = performance.now();
    await must('commit', await post(patronCode, copyCode, 'checkout'));
    steps.push(performance.now() - s); s = performance.now();
    await must('suggestions', await request(base, `/api/patrons/${patronCode}/recommendations`));
    steps.push(performance.now() - s);
    const total = performance.now() - t0;
    await must('reset return', await post(patronCode, copyCode, 'return'));
    return { total, steps };
  }

  const rawSingleMs = [];
  const rawDecoupledMs = [];
  const stepMs = [[], [], [], []];
  for (let i = -warmup; i < trials; i++) {
    const idx = i < 0 ? warmup + i : i;
    const patron = patrons[idx % patrons.length];
    // Both arms use the same patron; each gets its own copy so a slow return cannot leak across arms.
    const copyA = copies[(idx * 2) % copies.length];
    const copyB = copies[(idx * 2 + 1) % copies.length];
    let sMs; let d;
    if (idx % 2 === 0) { sMs = await single(patron, copyA); d = await decoupled(patron, copyB); }
    else { d = await decoupled(patron, copyB); sMs = await single(patron, copyA); }
    if (i < 0) continue;
    rawSingleMs.push(sMs);
    rawDecoupledMs.push(d.total);
    d.steps.forEach((ms, k) => stepMs[k].push(ms));
  }
  const withoutSuggestions = rawDecoupledMs.map((tot, i) => tot - stepMs[3][i]);
  return {
    summary: summarizeTrials(rawDecoupledMs, rawSingleMs),
    summaryWithoutSuggestions: summarizeTrials(withoutSuggestions, rawSingleMs),
    perStepMeanMs: { patronCheck: mean(stepMs[0]), bookVerification: mean(stepMs[1]), commit: mean(stepMs[2]), suggestions: mean(stepMs[3]) },
    rawSingleMs, rawDecoupledMs,
  };
}

module.exports = { summarizeTrials, runBench };

if (require.main === module) {
  const { startTestApi } = require('./start-test-api');
  (async () => {
    const api = await startTestApi();
    try {
      const token = await login(TEST_BASE);
      const result = await runBench({ token });
      fs.mkdirSync(RESULTS_DIR, { recursive: true });
      fs.writeFileSync(path.join(RESULTS_DIR, 'latency.json'), JSON.stringify({ banner: BANNER, ...result }, null, 2));
      console.log(JSON.stringify({ summary: result.summary, withoutSuggestions: result.summaryWithoutSuggestions, steps: result.perStepMeanMs }, null, 2));
    } finally {
      await api.stop();
    }
  })().catch((e) => { console.error(e); process.exitCode = 1; });
}
