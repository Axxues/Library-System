'use strict';
// Recommendation serving checks against a running test API (ML in the request path).
const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });
const mysql = require('mysql2/promise');
const { buildTrainingData } = require('../../ml-training-data');
const { loadModel, recommendWithModel } = require('../../ml/model');
const { TEST_DB, TEST_BASE, RESULTS_DIR, MODEL_FULL, BANNER } = require('./config');
const { request, login } = require('./http');
const { buildCoBorrow, buildPopularity, trainModelFile } = require('./effectiveness');
const { startTestApi } = require('./start-test-api');

function checkRecommendationShape(recs, { catalogIds, historyIds, scannedId }) {
  const v = [];
  if (recs.length > 5) v.push('more than 5 recommendations');
  const seen = new Set();
  for (const r of recs) {
    if (seen.has(r.id)) v.push(`duplicate id ${r.id}`);
    seen.add(r.id);
    if (!catalogIds.has(r.id)) v.push(`id ${r.id} not in catalog`);
    if (historyIds.has(r.id)) v.push(`id ${r.id} already in history`);
    if (scannedId !== undefined && r.id === scannedId) v.push(`id ${r.id} is the scanned book`);
    if (!r.title) v.push(`id ${r.id} missing title`);
  }
  return v;
}

async function runServingChecks({ base, token, data, model, allBooksPatronCode }) {
  const results = [];
  const add = (name, ok, detail, extra = {}) => results.push({ name, ok, detail, ...extra });
  const catalogIds = new Set(data.books.map((b) => b.id));
  const loansBy = (pid) => data.loans.filter((l) => l.patronId === pid);
  const idOf = new Map(data.patrons.map((p) => [p.code, p.id]));
  const recs = (code) => request(base, `/api/patrons/${encodeURIComponent(code)}/recommendations`);

  // Returning patron: shape + parity with the offline deployed ranker.
  const returning = data.patrons.map((p) => ({ p, n: loansBy(p.id).length })).sort((a, b) => b.n - a.n)[0].p;
  const hist = loansBy(returning.id).sort((a, b) => new Date(a.checkoutAt) - new Date(b.checkoutAt));
  const history = new Set(hist.map((l) => l.bookId));
  const r1 = await recs(returning.code);
  const apiIds = (r1.body.recommendations || []).map((r) => r.id);
  const shape1 = r1.status === 200 ? checkRecommendationShape(r1.body.recommendations, { catalogIds, historyIds: history }) : [`status ${r1.status}`];
  add('returning patron: 200, 5 clean recommendations', r1.status === 200 && apiIds.length === 5 && shape1.length === 0, shape1.join('; ') || `${returning.code}: ${apiIds}`);

  const offline = (patronId, scanned, loans) => recommendWithModel({
    patronId, scannedBookId: scanned, catalog: data.books, historyIds: [...new Set(loans.filter((l) => l.patronId === patronId).map((l) => l.bookId))],
    model, k: 5, coBorrow: scanned == null ? {} : buildCoBorrow(loans, scanned, patronId), popularity: buildPopularity(loans),
  });
  const last = hist[hist.length - 1].bookId;
  const expected1 = offline(returning.id, last, data.loans);
  add('returning patron: API equals offline deployed ranker', JSON.stringify(apiIds) === JSON.stringify(expected1), `api=${apiIds} offline=${expected1}`);

  // Cold-start patron (base seed patron with no loans).
  const r2 = await recs('P-0001');
  const ids2 = (r2.body.recommendations || []).map((r) => r.id);
  const exp2 = offline(idOf.get('P-0001'), null, data.loans);
  add('cold-start patron: popularity-driven list equals offline', r2.status === 200 && JSON.stringify(ids2) === JSON.stringify(exp2), `api=${ids2} offline=${exp2}`);

  // Edge codes never 500.
  for (const [label, code] of [['unknown code', 'P-9999'], ['SQL-ish code', "' OR 1=1 --"], ['10,000-char code', 'P'.repeat(10000)]]) {
    const r = await recs(code);
    add(`edge: ${label} is rejected cleanly`, [400, 404, 414].includes(r.status), `status ${r.status}`);
  }

  if (allBooksPatronCode) {
    const r = await recs(allBooksPatronCode);
    add('edge: patron who borrowed every title gets an empty list', r.status === 200 && r.body.recommendations.length === 0, `status ${r.status} recs=${(r.body.recommendations || []).length}`);
  }

  // Checkout/return piggyback recommendations.
  const cat = await request(base, '/api/catalog', { token });
  const copyRow = cat.body.find((c) => c.copyCode && c.status === 'Available' && !history.has(c.id));
  const co = await request(base, '/api/circulation', { method: 'POST', token, body: { patronCode: returning.code, copyCode: copyRow.copyCode, action: 'checkout' } });
  const shape3 = co.status === 200 ? checkRecommendationShape(co.body.recommendations, { catalogIds, historyIds: new Set([...history, copyRow.id]), scannedId: copyRow.id }) : [`status ${co.status} ${JSON.stringify(co.body)}`];
  add('checkout returns clean recommendations excluding scanned book and history', co.status === 200 && co.body.recommendations.length > 0 && shape3.length === 0, shape3.join('; ') || `${copyRow.copyCode} -> ${co.body.recommendations.map((r) => r.id)}`);
  const back = await request(base, '/api/circulation', { method: 'POST', token, body: { patronCode: returning.code, copyCode: copyRow.copyCode, action: 'return' } });
  add('return succeeds and restores the copy', back.status === 200, `status ${back.status}`);

  // Informational: does the receipt list titles with no copy on the shelf?
  const target = apiIds[0];
  const copies = cat.body.filter((c) => c.id === target && c.copyCode).map((c) => c.copyCode);
  const taken = [];
  for (const code of copies) {
    const t = await request(base, '/api/circulation', { method: 'POST', token, body: { patronCode: 'P-0001', copyCode: code, action: 'checkout' } });
    if (t.status === 200) taken.push(code);
  }
  const r4 = await recs(returning.code);
  const still = (r4.body.recommendations || []).some((r) => r.id === target);
  for (const code of taken) await request(base, '/api/circulation', { method: 'POST', token, body: { patronCode: 'P-0001', copyCode: code, action: 'return' } });
  add('INFO: recommended title with every copy borrowed is still recommended', true,
    `book ${target}: all ${taken.length}/${copies.length} copies borrowed, still recommended = ${still} (thesis says "available titles"; behavior change needs user approval)`,
    { info: true, availabilityNotFiltered: still && taken.length === copies.length });
  return results;
}

module.exports = { checkRecommendationShape, runServingChecks };

if (require.main === module) {
  (async () => {
    const conn = await mysql.createConnection({
      host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD || '', database: TEST_DB,
    });
    const ALL = 'P-ALLTITLES';
    let api;
    try {
      const [patrons] = await conn.query('SELECT id, code FROM Patrons ORDER BY id');
      const [books] = await conn.query('SELECT id, author, genre, title FROM Books ORDER BY id');
      const [loans] = await conn.query('SELECT l.patronId, c.bookId, l.checkoutAt FROM Loans l JOIN BookCopies c ON c.id=l.copyId ORDER BY l.id');
      const data = buildTrainingData({ books, patrons, loans });
      if (!fs.existsSync(MODEL_FULL)) await trainModelFile(data, MODEL_FULL);
      const model = loadModel(MODEL_FULL, { warn: false });

      const [ins] = await conn.query('INSERT INTO Patrons (code, name) VALUES (?, ?)', [ALL, 'All Titles']);
      const [copyRows] = await conn.query('SELECT MIN(id) AS id FROM BookCopies GROUP BY bookId');
      await conn.query('INSERT INTO Loans (patronId, copyId, checkoutAt, dueAt, returnAt) VALUES ?',
        [copyRows.map((c) => [ins.insertId, c.id, '2026-01-01 10:00:00', '2026-01-08 10:00:00', '2026-01-02 10:00:00'])]);

      api = await startTestApi();
      const token = await login(TEST_BASE);
      const results = await runServingChecks({ base: TEST_BASE, token, data, model, allBooksPatronCode: ALL });
      fs.mkdirSync(RESULTS_DIR, { recursive: true });
      fs.writeFileSync(path.join(RESULTS_DIR, 'serving.json'), JSON.stringify({ banner: BANNER, results }, null, 2));
      for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}  ${r.detail}`);
      if (results.some((r) => !r.ok)) process.exitCode = 1;
    } finally {
      if (api) await api.stop();
      await conn.query('DELETE l FROM Loans l JOIN Patrons p ON p.id=l.patronId WHERE p.code=?', [ALL]);
      await conn.query('DELETE FROM Patrons WHERE code=?', [ALL]);
      await conn.end();
    }
  })().catch((e) => { console.error(e); process.exitCode = 1; });
}
