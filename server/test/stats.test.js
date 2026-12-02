// Live-API test (needs the server + seeded DB, like circulation.test.js): totals and paging must be
// correct beyond 500 loans. Regression for the Desk/Loans silent truncation at 500.
const test = require('node:test');
const assert = require('node:assert');
const { getPool } = require('../db');

const BASE = process.env.TEST_BASE || 'http://localhost:4000';
const MARK = '2026-01-01 00:00:00';
let token;
let firstId;

async function get(path) {
  const r = await fetch(BASE + path, { headers: { Authorization: 'Bearer ' + token } });
  return { status: r.status, body: await r.json() };
}
const count = async (sql, params = []) => Number((await (await getPool()).query(sql, params))[0][0].n);

test.before(async () => {
  const r = await (await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'admin', password: 'admin123' }) })).json();
  token = r.token;
  const pool = await getPool();
  const [[p]] = await pool.query('SELECT id FROM Patrons ORDER BY id LIMIT 1');
  const [[c]] = await pool.query('SELECT id FROM BookCopies ORDER BY id LIMIT 1');
  const rows = Array.from({ length: 600 }, (_, i) => [p.id, c.id, new Date(Date.now() - (i + 1) * 60000), new Date(Date.now() + 7 * 864e5), new Date(Date.now() - i * 60000)]);
  const [res] = await pool.query('INSERT INTO Loans (patronId, copyId, checkoutAt, dueAt, returnAt) VALUES ?', [rows]);
  firstId = res.insertId;
});

test.after(async () => {
  const pool = await getPool();
  await pool.query('DELETE FROM Loans WHERE id >= ? AND id < ?', [firstId, firstId + 600]);
  await pool.end();
});

test('GET /api/loans/summary counts every loan, not just the newest 500', async () => {
  const r = await get('/api/loans/summary');
  assert.strictEqual(r.status, 200);
  assert.strictEqual(r.body.all, await count('SELECT COUNT(*) AS n FROM Loans'));
  assert.strictEqual(r.body.returned, await count('SELECT COUNT(*) AS n FROM Loans WHERE returnAt IS NOT NULL'));
  assert.strictEqual(r.body.active, await count('SELECT COUNT(*) AS n FROM Loans WHERE returnAt IS NULL'));
  assert.strictEqual(r.body.overdue, await count('SELECT COUNT(*) AS n FROM Loans WHERE returnAt IS NULL AND dueAt < NOW()'));
  assert.ok(r.body.all >= 600);
});

test('GET /api/stats/overview aggregates over all loans', async () => {
  const r = await get('/api/stats/overview');
  assert.strictEqual(r.status, 200);
  const o = r.body;
  assert.strictEqual(o.loans.total, await count('SELECT COUNT(*) AS n FROM Loans'));
  assert.strictEqual(o.catalog.titles, await count('SELECT COUNT(*) AS n FROM Books WHERE archivedAt IS NULL'));
  assert.strictEqual(o.catalog.copies, await count('SELECT COUNT(*) AS n FROM BookCopies WHERE archivedAt IS NULL'));
  assert.strictEqual(o.catalog.available, await count("SELECT COUNT(*) AS n FROM BookCopies WHERE archivedAt IS NULL AND status='Available'"));
  assert.strictEqual(o.trend.length, 8);
  const since = new Date(); since.setDate(1); since.setHours(0, 0, 0, 0); since.setMonth(since.getMonth() - 7);
  assert.strictEqual(o.trend.reduce((s, t) => s + t.n, 0), await count('SELECT COUNT(*) AS n FROM Loans WHERE checkoutAt >= ?', [since]));
  assert.ok(o.recent.length > 0 && o.recent.length <= 6);
  assert.ok(o.recent.every((l, i, a) => i === 0 || new Date(a[i - 1].checkoutAt) >= new Date(l.checkoutAt)));
  assert.ok(typeof o.insights.genre === 'string' && typeof o.insights.title === 'string' && typeof o.insights.reader === 'string');
  assert.ok(o.popular.length <= 3);
  assert.ok(Array.isArray(o.overdue) && o.overdue.length <= 4);
  assert.strictEqual(o.loans.active, await count('SELECT COUNT(*) AS n FROM Loans WHERE returnAt IS NULL'));
});

test('GET /api/stats/overview returns no replacement characters', async () => {
  // stats.routes.js once held a Windows-1252 em dash (byte 0x97). Node decoded it
  // as U+FFFD and the Desk page drew a tofu box for the empty-state placeholders.
  // Any U+FFFD reaching a client means a source file was saved in a non-UTF-8
  // encoding, so assert the whole payload is clean.
  const r = await get('/api/stats/overview');
  assert.strictEqual(r.status, 200);
  const raw = JSON.stringify(r.body);
  assert.ok(!raw.includes('\uFFFD'), 'payload contains U+FFFD — check source file encodings');
});

test('GET /api/loans pages with limit and offset', async () => {
  const a = await get('/api/loans?limit=100&offset=0');
  const b = await get('/api/loans?limit=100&offset=100');
  assert.strictEqual(a.body.length, 100);
  assert.strictEqual(b.body.length, 100);
  assert.ok(!a.body.some((x) => b.body.some((y) => y.id === x.id)));
});

test('GET /api/loans?status=returned lists only returned loans and ?q= searches all loans', async () => {
  const ret = await get('/api/loans?status=returned&limit=50');
  assert.strictEqual(ret.status, 200);
  assert.ok(ret.body.length > 0 && ret.body.every((l) => l.returnAt));
  const pool = await getPool();
  const [[p]] = await pool.query('SELECT code FROM Patrons ORDER BY id LIMIT 1');
  const q = await get('/api/loans?limit=1000&q=' + encodeURIComponent(p.code));
  assert.strictEqual(q.status, 200);
  assert.ok(q.body.length > 500, 'search must reach beyond the first 500 rows');
  assert.ok(q.body.every((l) => l.patronCode === p.code));
  const none = await get('/api/loans?q=' + encodeURIComponent('zzz-no-such-thing'));
  assert.deepStrictEqual(none.body, []);
});
