// test/catalog.test.js — live-DB test, needs seeded MariaDB (same setup as test/db.test.js)
const test = require('node:test');
const assert = require('node:assert');
const { getPool } = require('../db');

test.after(async () => {
  await getPool().end();
});

const BASE = process.env.TEST_BASE || 'http://localhost:4000';
async function login() {
  const r = await (await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'staff1', password: 'staff123' }) })).json();
  return r.token;
}
test('BookCopies has condition column defaulting to Good', async () => {
  const pool = await getPool();
  // Windows MariaDB runs with lower_case_table_names=1, so information_schema
  // reports TABLE_NAME in lowercase; compare it case-insensitively.
  const [cols] = await pool.query(
    "SELECT COLUMN_DEFAULT FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=? AND LOWER(TABLE_NAME)='bookcopies' AND COLUMN_NAME='condition'",
    [process.env.DB_NAME || 'LibraryDB']
  );
  assert.strictEqual(cols.length, 1, 'condition column exists');
  assert.match(cols[0].COLUMN_DEFAULT, /Good/);
  const [chk] = await pool.query(
    "SELECT CHECK_CLAUSE FROM information_schema.CHECK_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=? AND CHECK_CLAUSE LIKE '%Worn%'",
    [process.env.DB_NAME || 'LibraryDB']
  );
  assert.ok(chk.length >= 1, 'condition CHECK exists');
  assert.ok(chk.some((r) => /Good/.test(r.CHECK_CLAUSE) && /Worn/.test(r.CHECK_CLAUSE) && /Damaged/.test(r.CHECK_CLAUSE)), 'condition CHECK covers Good/Worn/Damaged');
});
test('POST /api/catalog creates book with N coded copies', async () => {
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await login() };
  const title = 'Plan Test Book ' + Date.now();
  const r = await fetch(BASE + '/api/catalog', { method: 'POST', headers: H, body: JSON.stringify({ title, author: 'QA', genre: 'Test', copies: 2 }) });
  assert.strictEqual(r.status, 200);
  const d = await r.json();
  assert.strictEqual(d.copies.length, 2);
  assert.ok(/^B-COPY-\d{3,}$/.test(d.copies[0].copyCode));
  assert.strictEqual(d.copies[0].qrUrl, '/api/qr/' + d.copies[0].copyCode);
  assert.ok(d.copies[1].copyCode > d.copies[0].copyCode, 'codes ascend');
});
test('two rapid catalog posts allocate unique ascending copy codes', async () => {
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await login() };
  const stamp = Date.now();
  const post = (i) => fetch(BASE + '/api/catalog', { method: 'POST', headers: H, body: JSON.stringify({ title: 'Rapid Book ' + stamp + '-' + i, author: 'QA', genre: 'Test', copies: 2 }) });
  const [r1, r2] = await Promise.all([post(1), post(2)]);
  assert.strictEqual(r1.status, 200);
  assert.strictEqual(r2.status, 200);
  const d1 = await r1.json();
  const d2 = await r2.json();
  assert.strictEqual(d1.copies.length, 2);
  assert.strictEqual(d2.copies.length, 2);
  const codes1 = d1.copies.map((c) => c.copyCode);
  const codes2 = d2.copies.map((c) => c.copyCode);
  assert.ok(codes1[1] > codes1[0], 'first post codes ascend');
  assert.ok(codes2[1] > codes2[0], 'second post codes ascend');
  const all = [...codes1, ...codes2];
  assert.strictEqual(new Set(all).size, 4, 'codes are unique across both posts');
  for (const code of all) assert.match(code, /^B-COPY-\d{3,}$/);
});
test('POST /api/catalog rejects missing title and bad copies', async () => {
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await login() };
  const bad1 = await fetch(BASE + '/api/catalog', { method: 'POST', headers: H, body: JSON.stringify({ author: 'QA', genre: 'Test', copies: 1 }) });
  assert.strictEqual(bad1.status, 400);
  const bad2 = await fetch(BASE + '/api/catalog', { method: 'POST', headers: H, body: JSON.stringify({ title: 'X', author: 'QA', genre: 'Test', copies: 51 }) });
  assert.strictEqual(bad2.status, 400);
});
test('POST /api/catalog rejects a cover over 200000 characters', async () => {
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await login() };
  const r = await fetch(BASE + '/api/catalog', { method: 'POST', headers: H, body: JSON.stringify({ title: 'Big Cover ' + Date.now(), author: 'QA', genre: 'Test', copies: 1, cover: 'data:image/png;base64,' + 'x'.repeat(200000) }) });
  assert.strictEqual(r.status, 400);
  assert.deepStrictEqual(await r.json(), { error: 'cover must be an image under ~150KB' });
});
test('PATCH condition round-trips and GET exposes it', async () => {
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await login() };
  const created = await (await fetch(BASE + '/api/catalog', { method: 'POST', headers: H, body: JSON.stringify({ title: 'Cond Book ' + Date.now(), author: 'QA', genre: 'Test', copies: 1 }) })).json();
  const code = created.copies[0].copyCode;
  try {
  const set = await fetch(BASE + '/api/copies/' + code + '/condition', { method: 'PATCH', headers: H, body: JSON.stringify({ condition: 'Damaged' }) });
  assert.strictEqual(set.status, 200);
  assert.deepStrictEqual(await set.json(), { copyCode: code, condition: 'Damaged', note: null });
  const cat = await (await fetch(BASE + '/api/catalog', { headers: { Authorization: 'Bearer ' + await login() } })).json();
  assert.strictEqual(cat.find((r) => r.copyCode === code).condition, 'Damaged');
  const bad = await fetch(BASE + '/api/copies/' + code + '/condition', { method: 'PATCH', headers: H, body: JSON.stringify({ condition: 'Broken' }) });
  assert.strictEqual(bad.status, 400);
  const missing = await fetch(BASE + '/api/copies/NOPE-000/condition', { method: 'PATCH', headers: H, body: JSON.stringify({ condition: 'Good' }) });
  assert.strictEqual(missing.status, 404);
  } finally {
    try { await fetch(BASE + '/api/copies/' + code + '/condition', { method: 'PATCH', headers: H, body: JSON.stringify({ condition: 'Good' }) }); } catch {}
  }
});
test('PATCH condition note round-trips, trims, and rejects overlong', async () => {
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await login() };
  const created = await (await fetch(BASE + '/api/catalog', { method: 'POST', headers: H, body: JSON.stringify({ title: 'Note Book ' + Date.now(), author: 'QA', genre: 'Test', copies: 1 }) })).json();
  const code = created.copies[0].copyCode;
  try {
    const set = await fetch(BASE + '/api/copies/' + code + '/condition', { method: 'PATCH', headers: H, body: JSON.stringify({ condition: 'Worn', note: '  torn page 42  ' }) });
    assert.strictEqual(set.status, 200);
    assert.deepStrictEqual(await set.json(), { copyCode: code, condition: 'Worn', note: 'torn page 42' });
    const cat = await (await fetch(BASE + '/api/catalog', { headers: { Authorization: 'Bearer ' + await login() } })).json();
    assert.strictEqual(cat.find((r) => r.copyCode === code).conditionNote, 'torn page 42');
    const long = await fetch(BASE + '/api/copies/' + code + '/condition', { method: 'PATCH', headers: H, body: JSON.stringify({ condition: 'Worn', note: 'x'.repeat(501) }) });
    assert.strictEqual(long.status, 400);
    const clear = await fetch(BASE + '/api/copies/' + code + '/condition', { method: 'PATCH', headers: H, body: JSON.stringify({ condition: 'Good', note: '   ' }) });
    assert.deepStrictEqual(await clear.json(), { copyCode: code, condition: 'Good', note: null });
  } finally {
    try { await fetch(BASE + '/api/copies/' + code + '/condition', { method: 'PATCH', headers: H, body: JSON.stringify({ condition: 'Good' }) }); } catch {}
  }
});
