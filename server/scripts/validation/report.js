'use strict';
// Renders RESULTS_DIR/*.json into the Markdown validation report.
const fs = require('node:fs');
const path = require('node:path');
const { RESULTS_DIR, BANNER } = require('./config');
const { band } = require('./metrics');
const { lrrBand } = require('./stats');

const NOT_RUN = '_not run_\n';
const f3 = (x) => (Number.isFinite(x) ? x.toFixed(3) : 'n/a');
const f2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : 'n/a');
const KS = [3, 5, 10];

function effectivenessSection(e) {
  if (!e) return NOT_RUN;
  const out = [`Chronological 80/20 split: ${e.meta.trainLoans} train / ${e.meta.testLoans} test loans; sessions: all ${e.meta.sessions.all}, returning ${e.meta.sessions.returning}, cold-start ${e.meta.sessions.coldStart}.\n`];
  for (const [cohort, rules] of Object.entries(e.results)) {
    for (const [rule, rankers] of Object.entries(rules)) {
      const label = rule === 'strict' ? 'strict held-out relevance (primary)' : 'thesis metadata-affinity relevance (comparison only: any book sharing an author or genre with the history counts, so scores are inflated)';
      out.push(`### ${cohort} / ${label}\n`);
      out.push(`| Ranker | ${['P', 'R', 'MRR'].flatMap((m) => KS.map((k) => `${m}@${k}`)).join(' | ')} |`);
      out.push(`|---|${'---|'.repeat(9)}`);
      for (const [name, a] of Object.entries(rankers)) {
        const cells = [['precision', 'precision'], ['recall', 'recall'], ['mrr', 'mrr']].flatMap(([key, metric]) => KS.map((k) => `${f3(a[key][k])} (${band(metric, a[key][k])})`));
        out.push(`| ${name} | ${cells.join(' | ')} |`);
      }
      out.push('');
    }
  }
  return out.join('\n');
}

function efficiencySection(l) {
  if (!l) return NOT_RUN;
  const row = (label, s) => `| ${label} | ${s.n} | ${f2(s.meanDecoupled)} | ${f2(s.meanSingle)} | ${f2(s.lrr)}% (${lrrBand(s.lrr)}) | ${f3(s.t)} | ${s.df} | ${s.p.toExponential(3)} | ${s.significant ? 'significant' : 'not significant'} |`;
  const steps = l.perStepMeanMs;
  return [
    '| Variant | n | mean decoupled (ms) | mean single (ms) | LRR | t | df | p | verdict (alpha 0.05) |',
    '|---|---|---|---|---|---|---|---|---|',
    row('as built (4 requests vs 1)', l.summary),
    row('excluding the suggestions request', l.summaryWithoutSuggestions),
    '',
    `Mean per-step time (ms): patron check ${f2(steps.patronCheck)}, book verification ${f2(steps.bookVerification)}, commit ${f2(steps.commit)}, suggestions ${f2(steps.suggestions)}.`,
    '',
    'Limitations: the decoupled arm is built from existing endpoints. The only lookup endpoints return full patron and catalog lists, which inflates the decoupled arm, and the commit endpoint always computes recommendations, so suggestions are computed twice. Both effects favour the single pipeline; the second row removes the double computation. Timings were taken on a shared development machine and are indicative.',
    '',
  ].join('\n');
}

function servingSection(s) {
  if (!s) return NOT_RUN;
  return ['| Check | Result | Detail |', '|---|---|---|', ...s.results.map((r) => `| ${r.name} | ${r.info ? 'INFO' : r.ok ? 'PASS' : 'FAIL'} | ${String(r.detail).replace(/\|/g, '/')} |`), ''].join('\n');
}

function loadSection(load) {
  const levels = Object.keys(load || {}).sort((a, b) => a - b);
  if (!levels.length) return NOT_RUN;
  const out = [];
  for (const v of levels) {
    const r = load[v];
    out.push(`### ${v} concurrent users (${r.durationMs / 1000}s mixed workload)\n`);
    out.push(`- Same-copy race: ${r.sameCopyRace.successes} success(es) (expected 1). Borrow-limit race: ${r.limitRace.successes} (expected 3).`);
    out.push(`- Invariants: ${Object.values(r.invariants).every((a) => a.length === 0) ? 'clean' : 'VIOLATED ' + JSON.stringify(r.invariants)}. Logs added ${r.logs.added} vs ${r.logs.okCirculations} successful circulations.`);
    out.push(`- Login storm (80 requests): ${JSON.stringify(r.loginStorm.byStatus)}. Model-file swap under load: ${JSON.stringify(r.modelSwap.byClass)}.`);
    out.push(`- Defects (5xx other than 503, unexpected 4xx, invalid recommendations): ${r.defects}. This is not a capacity verdict: see the success and shed columns below.`);
    if (r.modelSwapProbe) out.push(`- Model-swap probe: good artifact stable = ${r.modelSwapProbe.goodStable}, fallback observed for bad artifacts = ${r.modelSwapProbe.fallbackObserved}.`);
    if (r.retries !== undefined) out.push(`- Client retries on 503 during the run: ${r.retries}; open loans afterwards: ${r.openLoansAfter}.`);
    out.push('');
    out.push('| Endpoint | requests | success | shed (503) | outcomes | p50 ok ms | p95 ok ms | p99 ok ms |', '|---|---|---|---|---|---|---|---|');
    const pct = (x) => (Number.isFinite(x) ? (x * 100).toFixed(1) + '%' : 'n/a');
    for (const [name, e] of Object.entries(r.mixed.perEndpoint)) {
      out.push(`| ${name} | ${e.count} | ${pct(e.okRate)} | ${pct(e.shedRate)} | ${Object.entries(e.byClass).map(([k, n]) => `${k}: ${n}`).join(', ')} | ${f2(e.p50)} | ${f2(e.p95)} | ${f2(e.p99)} |`);
    }
    out.push('');
  }
  return out.join('\n');
}

function browserSection(b) {
  if (!b) return NOT_RUN;
  return ['| Tab | URL | Console errors | Failed requests |', '|---|---|---|---|',
    ...b.tabs.map((t) => `| ${t.role} | ${t.url} | ${t.consoleErrors.length ? t.consoleErrors.join('; ') : 'none'} | ${t.failedRequests.length ? t.failedRequests.join('; ') : 'none'} |`), ''].join('\n');
}

// PowerShell's ConvertTo-Json wraps arrays as { value: [...], Count }; accept both shapes.
function normalizeFindings(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.flatMap(normalizeFindings);
  if (Array.isArray(raw.value)) return normalizeFindings(raw.value);
  return [raw];
}

function findingsSection(raw) {
  const findings = normalizeFindings(raw);
  if (!findings.length) return '_none recorded_\n';
  return ['| ID | Severity | Area | Title | Status |', '|---|---|---|---|---|',
    ...findings.map((f) => `| ${f.id} | ${f.severity} | ${f.area} | ${f.title} | ${f.status} |`), '',
    ...findings.map((f) => `**${f.id}** ${f.repro}\n`)].join('\n');
}

function renderReport(results = {}) {
  return [
    BANNER,
    '',
    '# Thesis Chapter 2 Validation Report',
    '',
    '## Formula verification',
    'Precision@K, Recall@K and MRR are implemented in `server/scripts/validation/metrics.js` and checked against hand-computed fixtures (`fixtures/metrics.json`) that `ml/evaluate.py` is also checked against (`ml/test_metric_fixtures.py`). LRR, the paired t-test (p-values pinned to scipy at df 4 and df 99), Likert weighted mean, sample SD (N-1) and all scale boundaries are in `stats.js` (`server/test/validation-*.test.js`).',
    '',
    '## Effectiveness',
    effectivenessSection(results.effectiveness),
    '## Efficiency',
    efficiencySection(results.latency),
    '## Serving checks',
    servingSection(results.serving),
    '## Concurrency',
    loadSection(results.load),
    '## Browser',
    browserSection(results.browser),
    '## Findings',
    findingsSection(results.findings),
    '## Calls I made',
    '- Thesis ranges leave gaps (e.g. 0.695, 39.95, 4.205); a score takes the band whose lower bound it reaches, and Likert means are rounded to 2 dp first.',
    '- Added an optional `ML_MODEL_PATH` env var so the isolated test instance serves its own artifact.',
    '- The standalone tri-hybrid ranker is evaluated in Node through the production `recommend()`, not ported to Python.',
    '',
  ].join('\n');
}

function readJson(name) {
  const p = path.join(RESULTS_DIR, name);
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : null;
}

module.exports = { renderReport, normalizeFindings };

if (require.main === module) {
  const load = {};
  for (const v of [10, 50, 100]) { const r = readJson(`load-${v}.json`); if (r) load[v] = r; }
  const md = renderReport({
    effectiveness: readJson('effectiveness.json'), latency: readJson('latency.json'), serving: readJson('serving.json'),
    load, browser: readJson('browser.json'), findings: readJson('findings.json'),
  });
  const out = path.resolve(__dirname, '..', '..', '..', 'docs', 'superpowers', 'reports', '2026-12-02-thesis-validation-report.md');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, md);
  console.log('wrote', out);
}
