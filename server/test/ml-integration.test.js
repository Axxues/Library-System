// test/ml-integration.test.js — live-API test, needs server on :4000 + seeded MariaDB
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const { getPool } = require('../db');
const { loadModel, recommendWithModel, MODEL_PATH } = require('../ml/model');

const BASE = process.env.TEST_BASE || 'http://localhost:4000';

test.after(async () => {
  await getPool().end();
});

async function login() {
  const r = await fetch(BASE + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'admin123' }),
  });
  const body = await r.json();
  assert.ok(body.token, 'admin login returned a token');
  return body.token;
}

function assertRecShape(recs) {
  assert.ok(Array.isArray(recs), 'recommendations is an array');
  assert.ok(recs.length <= 5, 'at most five recommendations');
  for (const r of recs) {
    assert.deepStrictEqual(Object.keys(r).sort(), ['author', 'genre', 'id', 'title']);
    assert.strictEqual(typeof r.id, 'number', 'recommendation id is numeric');
    assert.strictEqual(typeof r.title, 'string', 'recommendation title is a string');
    assert.ok(r.author === null || typeof r.author === 'string', 'author is a string or null');
    assert.ok(r.genre === null || typeof r.genre === 'string', 'genre is a string or null');
  }
}

// Mirrors buildRecs' SQL inputs and scores them with the loaded artifact.
// Computed live so concurrent catalog growth cannot make the expectation stale.
// It must also mirror buildRecs' availability filter: a title whose every copy
// is out (or archived) is dropped by the API, and without the same filter a
// loan created earlier in the suite makes this assertion fail for no real reason.
async function modelExpectedIds(patronId, scannedBookId) {
  const pool = await getPool();
  const [cat] = await pool.query('SELECT id, author, genre, title FROM Books');
  const [histRows] = await pool.query('SELECT DISTINCT b.id FROM Loans l JOIN BookCopies c ON c.id=l.copyId JOIN Books b ON b.id=c.bookId WHERE l.patronId=?', [patronId]);
  const [co] = await pool.query(`SELECT b2.id AS id, COUNT(*) AS n FROM Loans l1 JOIN Loans l2 ON l1.patronId=l2.patronId AND l1.id<>l2.id JOIN BookCopies c2 ON c2.id=l2.copyId JOIN Books b2 ON b2.id=c2.bookId JOIN BookCopies cs ON cs.id=l1.copyId WHERE l1.patronId<>? AND cs.bookId=? GROUP BY b2.id`, [patronId, scannedBookId]);
  const [pop] = await pool.query('SELECT b.id AS id, COUNT(l.id) AS n FROM Books b LEFT JOIN BookCopies c ON c.bookId=b.id LEFT JOIN Loans l ON l.copyId=c.id GROUP BY b.id');
  const [avail] = await pool.query("SELECT c.bookId, SUM(c.status='Available') AS available FROM BookCopies c JOIN Books b ON b.id=c.bookId WHERE b.archivedAt IS NULL AND c.archivedAt IS NULL GROUP BY c.bookId");
  const availableIds = new Set(avail.filter((r) => Number(r.available) > 0).map((r) => r.bookId));
  const candidates = cat.filter((b) => availableIds.has(b.id) || b.id === scannedBookId);
  return recommendWithModel({
    patronId,
    scannedBookId,
    catalog: candidates,
    historyIds: histRows.map((x) => x.id),
    model: loadModel(),
    k: 5,
    coBorrow: Object.fromEntries(co.map((x) => [x.id, x.n])),
    popularity: Object.fromEntries(pop.map((x) => [x.id, x.n])),
  });
}

async function lastScannedBookId(patronId) {
  const [rows] = await (await getPool()).query('SELECT b.id AS bookId FROM Loans l JOIN BookCopies c ON c.id=l.copyId JOIN Books b ON b.id=c.bookId WHERE l.patronId=? ORDER BY l.checkoutAt DESC LIMIT 1', [patronId]);
  return rows[0] ? rows[0].bookId : null;
}

async function addBook(token, title, copies) {
  const r = await fetch(BASE + '/api/catalog', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ title, author: 'ML Integration QA', genre: 'Test', copies }),
  });
  assert.strictEqual(r.status, 200, 'catalog POST succeeded');
  return r.json();
}

async function circulation(token, patronCode, copyCode, action) {
  const r = await fetch(BASE + '/api/circulation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ patronCode, copyCode, action }),
  });
  const text = await r.text();
  let body;
  try { body = JSON.parse(text); } catch { body = { raw: text }; }
  return { status: r.status, body };
}

test('GET patron recommendations returns unchanged shape with ML-scored ids', async () => {
  const token = await login();
  const r = await fetch(BASE + '/api/patrons/P-0001/recommendations', { headers: { Authorization: 'Bearer ' + token } });
  assert.strictEqual(r.status, 200);
  const d = await r.json();
  assert.deepStrictEqual(Object.keys(d).sort(), ['activeLoans', 'patron', 'recommendations']);
  assert.ok(Array.isArray(d.activeLoans));
  assertRecShape(d.recommendations);

  const [rows] = await (await getPool()).query("SELECT id FROM Patrons WHERE code='P-0001'");
  const expected = await modelExpectedIds(rows[0].id, await lastScannedBookId(rows[0].id));
  assert.deepStrictEqual(d.recommendations.map((x) => x.id), expected, 'patron endpoint must serve model-scored rankings');
});

test('two catalog POSTs with copies:2 yield unique ascending B-COPY codes', async () => {
  const token = await login();
  const stamp = Date.now();
  // Two calls x two copies = four codes (the brief says "eight", which is an
  // arithmetic slip; the verbatim copies:2 value is kept).
  const first = await addBook(token, 'ML Copy Code A ' + stamp, 2);
  const second = await addBook(token, 'ML Copy Code B ' + stamp, 2);
  const calls = [first.copies.map((x) => x.copyCode), second.copies.map((x) => x.copyCode)];
  const all = calls.flat();

  assert.strictEqual(all.length, 4);
  assert.ok(all.every((c) => /^B-COPY-\d{3,}$/.test(c)), 'all codes use the B-COPY- prefix');
  assert.strictEqual(new Set(all).size, 4, 'no duplicate copy codes across both calls');
  for (const codes of calls) {
    assert.strictEqual(codes.length, 2);
    const nums = codes.map((c) => Number(c.slice('B-COPY-'.length)));
    assert.ok(nums[1] > nums[0], 'codes ascend within a call: ' + codes.join(','));
  }
  const firstMax = Math.max(...calls[0].map((c) => Number(c.slice('B-COPY-'.length))));
  const secondMin = Math.min(...calls[1].map((c) => Number(c.slice('B-COPY-'.length))));
  assert.ok(secondMin > firstMax, 'second call starts above the first call: ' + all.join(','));
});

test('circulation checkout serves ML-scored recommendations and keeps ms logging', async () => {
  const token = await login();
  const book = await addBook(token, 'ML Circulation Seed ' + Date.now(), 1);
  const copyCode = book.copies[0].copyCode;
  const [rows] = await (await getPool()).query("SELECT id FROM Patrons WHERE code='P-0001'");
  const patronId = rows[0].id;

  const out = await circulation(token, 'P-0001', copyCode, 'checkout');
  assert.strictEqual(out.status, 200, JSON.stringify(out.body));
  try {
    assert.deepStrictEqual(Object.keys(out.body).sort(), ['condition', 'loan', 'ms', 'recommendations']);
    assert.strictEqual(typeof out.body.ms, 'number');
    assertRecShape(out.body.recommendations);
    const expected = await modelExpectedIds(patronId, book.book.id);
    assert.deepStrictEqual(out.body.recommendations.map((x) => x.id), expected, 'circulation endpoint must serve model-scored rankings');
  } finally {
    const back = await circulation(token, 'P-0001', copyCode, 'return');
    assert.strictEqual(back.status, 200, JSON.stringify(back.body));
  }
});

test('a swapped artifact cannot break the endpoint and unknown patrons fall back', async () => {
  const token = await login();
  const existed = fs.existsSync(MODEL_PATH);
  const original = existed ? fs.readFileSync(MODEL_PATH) : null;
  // Valid per loadModel's schema, but no vector for any real patron: a fresh
  // load would force the baseline fallback rather than scoring silently.
  const fixture = { version: 1, userIds: [999999], userVectors: [[1]], itemIds: [1], itemVectors: [[1]], metadata: {}, popularity: {} };
  try {
    fs.writeFileSync(MODEL_PATH, JSON.stringify(fixture));
    const r = await fetch(BASE + '/api/patrons/P-0001/recommendations', { headers: { Authorization: 'Bearer ' + token } });
    assert.strictEqual(r.status, 200, 'endpoint survives an artifact swap');
    const d = await r.json();
    assertRecShape(d.recommendations);

    // Genuine fallback path: a synthetic patron has no vector in the loaded model.
    const created = await (await fetch(BASE + '/api/patrons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ firstName: 'ML', lastName: 'Fallback ' + Date.now() }),
    })).json();
    const fb = await fetch(BASE + '/api/patrons/' + created.code + '/recommendations', { headers: { Authorization: 'Bearer ' + token } });
    assert.strictEqual(fb.status, 200, 'unknown patron still receives baseline recommendations');
    const fbBody = await fb.json();
    assert.ok(Array.isArray(fbBody.activeLoans));
    assertRecShape(fbBody.recommendations);
  } finally {
    if (existed) fs.writeFileSync(MODEL_PATH, original);
    else fs.unlinkSync(MODEL_PATH);
  }
});
