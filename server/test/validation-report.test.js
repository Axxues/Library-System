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
