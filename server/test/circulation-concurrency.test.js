// Live-API stress test: one patron's checkouts and returns running concurrently must never hit a
// database deadlock (which surfaced as a 500 and left copies stuck as Borrowed).
const test = require('node:test');
const assert = require('node:assert');
const { getPool } = require('../db');

const BASE = process.env.TEST_BASE || 'http://localhost:4000';
let token;
const copyCodes = [];

async function post(path, body) {
  const r = await fetch(BASE + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
}

test.before(async () => {
  token = (await (await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'admin', password: 'admin123' }) })).json()).token;
  const r = await post('/api/catalog', { title: 'Deadlock Stress ' + Date.now(), author: 'QA', genre: 'Test', copies: 12 });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  for (const c of r.body.copies) copyCodes.push(c.copyCode);
});

test.after(async () => {
  const pool = await getPool();
  await pool.end();
});

test('concurrent checkouts and returns for one patron never produce a 500', async () => {
  const statuses = {};
  const worker = async (copy, patron) => {
    for (let i = 0; i < 20; i++) {
      const out = await post('/api/circulation', { patronCode: patron, copyCode: copy, action: 'checkout' });
      statuses[out.status] = (statuses[out.status] || 0) + 1;
      if (out.status === 200) {
        const back = await post('/api/circulation', { patronCode: patron, copyCode: copy, action: 'return' });
        statuses[back.status] = (statuses[back.status] || 0) + 1;
        assert.strictEqual(back.status, 200, 'a return must succeed: ' + JSON.stringify(back.body));
      }
    }
  };
  await Promise.all(copyCodes.map((c, i) => worker(c, i % 2 === 0 ? 'P-0001' : 'P-0002')));
  assert.ok(!statuses[500], 'no 500s, got ' + JSON.stringify(statuses));
  const pool = await getPool();
  const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM BookCopies c LEFT JOIN Loans l ON l.copyId=c.id AND l.returnAt IS NULL WHERE c.status=\'Borrowed\' AND l.id IS NULL');
  assert.strictEqual(Number(n), 0, 'no copy may be left Borrowed without an open loan');
});
