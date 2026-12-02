const test = require('node:test');
const assert = require('node:assert');
const { getPool } = require('../db');

const BASE = process.env.TEST_BASE || 'http://localhost:4000';
const STAFF_HASH = '$2b$10$TtR6V/L2amno9eJoXpiULOgXX0l.hgAU0B1kdiBeSdkpUVAGX9Or6'; // staff123

test.after(async () => {
  await getPool().end();
});

async function login(username, password) {
  const r = await fetch(BASE + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  return { status: r.status, body: await r.json() };
}

async function staffToken() {
  const r = await login('staff1', 'staff123');
  assert.strictEqual(r.status, 200, 'seed staff login works');
  return r.body.token;
}

test('empty and malformed login bodies are JSON 400s, not stack traces', async () => {
  const empty = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.strictEqual(empty.status, 400);
  assert.match(empty.headers.get('content-type') || '', /application\/json/);
  assert.deepStrictEqual(Object.keys(await empty.json()), ['error']);

  const malformed = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad' });
  assert.strictEqual(malformed.status, 400);
  assert.match(malformed.headers.get('content-type') || '', /application\/json/);
});

test('staff tokens can register patrons and add books but not write conditions', async () => {
  const token = await staffToken();
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };
  const book = await fetch(BASE + '/api/catalog', { method: 'POST', headers: H, body: JSON.stringify({ title: 'Nope', author: 'QA', genre: 'Test', copies: 1 }) });
  assert.strictEqual(book.status, 200);
  const created = await book.json();
  const pool = await getPool();
  try {
    assert.ok(created.book && created.book.id, 'staff-created book is returned');
    const patron = await fetch(BASE + '/api/patrons', { method: 'POST', headers: H, body: JSON.stringify({ firstName: 'OnlyFirst' }) });
    assert.strictEqual(patron.status, 400); // past the role gate, rejected by validation
    const condition = await fetch(BASE + '/api/copies/B-COPY-001/condition', { method: 'PATCH', headers: H, body: JSON.stringify({ condition: 'Worn' }) });
    assert.strictEqual(condition.status, 403);
    // Circulation is a staff workflow and must not be blocked by the role gate.
    const circ = await fetch(BASE + '/api/circulation', { method: 'POST', headers: H, body: JSON.stringify({ action: 'bogus' }) });
    assert.strictEqual(circ.status, 400);
  } finally {
    if (created.book && created.book.id) {
      await pool.query('DELETE FROM BookCopies WHERE bookId=?', [created.book.id]);
      await pool.query('DELETE FROM Books WHERE id=?', [created.book.id]);
    }
  }
});

test('changing a password revokes older tokens and returns a usable one', async () => {
  const pool = await getPool();
  const username = 'revoke_' + Date.now();
  const [ins] = await pool.query("INSERT INTO Users (username, hash, role) VALUES (?, ?, 'staff')", [username, STAFF_HASH]);
  try {
    const first = await login(username, 'staff123');
    assert.strictEqual(first.status, 200);
    const H1 = { Authorization: 'Bearer ' + first.body.token };
    assert.strictEqual((await fetch(BASE + '/api/profile', { headers: H1 })).status, 200);

    const change = await fetch(BASE + '/api/settings/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...H1 },
      body: JSON.stringify({ current: 'staff123', next: 'secret456' }),
    });
    assert.strictEqual(change.status, 200);
    const changed = await change.json();
    assert.ok(changed.token, 'a replacement token is returned');

    assert.strictEqual((await fetch(BASE + '/api/profile', { headers: H1 })).status, 401, 'old token is rejected');
    assert.strictEqual((await fetch(BASE + '/api/profile', { headers: { Authorization: 'Bearer ' + changed.token } })).status, 200, 'new token works');
  } finally {
    await pool.query('DELETE FROM Users WHERE id=?', [ins.insertId]);
  }
});

test('loans list accepts bounded pagination and rejects bad limits', async () => {
  const token = await staffToken();
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token };
  const created = await fetch(BASE + '/api/circulation', {
    method: 'POST',
    headers: H,
    body: JSON.stringify({ patronCode: 'P-0003', copyCode: 'B-COPY-003', action: 'checkout' }),
  });
  assert.strictEqual(created.status, 200);
  try {
    const page = await fetch(BASE + '/api/loans?limit=1', { headers: H });
    assert.strictEqual(page.status, 200);
    assert.strictEqual((await page.json()).length, 1);
    assert.strictEqual((await fetch(BASE + '/api/loans?limit=0', { headers: H })).status, 400);
    assert.strictEqual((await fetch(BASE + '/api/loans?limit=1001', { headers: H })).status, 400);
  } finally {
    await fetch(BASE + '/api/circulation', {
      method: 'POST',
      headers: H,
      body: JSON.stringify({ patronCode: 'P-0003', copyCode: 'B-COPY-003', action: 'return' }),
    });
  }
});

test('repeated failed logins are throttled without locking out other accounts', async () => {
  const username = 'ghost_' + Date.now();
  let last = null;
  for (let i = 0; i < 9; i++) last = await login(username, 'wrong');
  assert.strictEqual(last.status, 429);
  const real = await login('staff1', 'staff123');
  assert.strictEqual(real.status, 200);
});

test('the public kiosk recommendation endpoint stays reachable without a token', async () => {
  const r = await fetch(BASE + '/api/patrons/P-0001/recommendations');
  assert.strictEqual(r.status, 200);
  const body = await r.json();
  assert.ok(Array.isArray(body.recommendations));
});
