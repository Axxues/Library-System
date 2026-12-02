// Report rendering: banner, graceful "not run" sections, band labels, findings.
const test = require('node:test');
const assert = require('node:assert');
const { renderReport } = require('../scripts/validation/report');

const BANNER = 'SYNTHETIC DATA - NOT THESIS RESULTS';

test('an empty result set renders the banner and marks every section not run', () => {
  const md = renderReport({});
  assert.ok(md.startsWith(BANNER) || md.split('\n').slice(0, 3).join('\n').includes(BANNER));
  for (const section of ['Effectiveness', 'Efficiency', 'Serving checks', 'Concurrency', 'Browser']) {
    const idx = md.indexOf('## ' + section);
    assert.ok(idx > -1, section);
    assert.ok(md.slice(idx, idx + 200).includes('not run'), section + ' not run');
  }
});

const agg = (p) => ({ precision: { 3: p, 5: p, 10: p }, recall: { 3: p, 5: p, 10: p }, mrr: { 3: p, 5: p, 10: p } });

test('effectiveness tables label scores with the thesis bands', () => {
  const md = renderReport({
    effectiveness: {
      meta: { trainLoans: 10, testLoans: 5, sessions: { all: 2, returning: 1, coldStart: 1 } },
      results: { all: { strict: { deployed: agg(0.8), popularity: agg(0.1) } } },
    },
  });
  assert.ok(md.includes('0.800 (Optimal)'));
  assert.ok(md.includes('0.100 (Poor)') || md.includes('0.100 (Unacceptable)'));
});

test('findings are listed with severity and status', () => {
  const md = renderReport({ findings: [{ id: 'F-9', severity: 'high', area: 'load', title: 'Thing broke', repro: 'do x', status: 'fixed' }] });
  assert.ok(md.includes('F-9') && md.includes('high') && md.includes('Thing broke') && md.includes('fixed'));
});

test('findings written by PowerShell as {value, Count} are unwrapped and never render "undefined"', () => {
  const wrapped = { value: [{ id: 'F-1', severity: 'high', area: 'a', title: 'T', repro: 'r', status: 'fixed' }, { id: 'F-2', severity: 'low', area: 'b', title: 'U', repro: 's', status: 'open' }], Count: 2 };
  const md = renderReport({ findings: wrapped });
  assert.ok(md.includes('F-1') && md.includes('F-2'));
  assert.ok(!md.includes('undefined'));
});

test('load section shows success and shed rates per endpoint and labels the defect check honestly', () => {
  const tier = {
    durationMs: 20000, sameCopyRace: { successes: 1 }, limitRace: { successes: 3 }, invariants: { a: [] }, logs: { added: 1, okCirculations: 1 },
    loginStorm: { byStatus: { 200: 1 } }, modelSwap: { byClass: { ok: 1 } }, defects: 0,
    mixed: { perEndpoint: { checkout: { count: 10, byClass: { ok: 3, backpressure: 7 }, okRate: 0.3, shedRate: 0.7, p50: 1, p95: 2, p99: 3 } } },
  };
  const md = renderReport({ load: { 50: tier } });
  assert.ok(md.includes('30.0%') && md.includes('70.0%'));
  assert.ok(md.includes('5xx other than 503'));
});

test('nested PowerShell wrappers inside an array are flattened into individual findings', () => {
  const f = (id) => ({ id, severity: 'low', area: 'a', title: 'T' + id, repro: 'r', status: 'open' });
  const md = renderReport({ findings: [{ value: [f('F-1'), f('F-2')], Count: 2 }, f('F-3')] });
  for (const id of ['F-1', 'F-2', 'F-3']) assert.ok(md.includes(id), id);
  assert.ok(!md.includes('undefined'));
});

test('effectiveness reports strict held-out relevance as primary and flags the metadata rule as inflated', () => {
  const md = renderReport({
    effectiveness: {
      meta: { trainLoans: 10, testLoans: 5, sessions: { all: 2, returning: 1, coldStart: 1 } },
      results: { all: { strict: { deployed: agg(0.2) }, thesis: { deployed: agg(0.9) } } },
    },
  });
  assert.ok(md.includes('strict held-out relevance (primary)'));
  assert.ok(md.includes('thesis metadata-affinity relevance (comparison only'));
});
