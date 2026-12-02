// test/circulation.test.js — live-API test, needs server on :4000 + seeded MariaDB
const test = require('node:test');
const assert = require('node:assert');
const { getPool } = require('../db');

test.after(async () => {
  await getPool().end();
});

const BASE = process.env.TEST_BASE || 'http://localhost:4000';
async function login() {
  const r = await (await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'admin', password: 'admin123' }) })).json();
  return r.token;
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
async function copyStatus(code) {
  const [rows] = await (await getPool()).query('SELECT status FROM BookCopies WHERE copyCode=?', [code]);
  return rows[0] && rows[0].status;
}
async function loanCount() {
  const [rows] = await (await getPool()).query('SELECT COUNT(*) AS n FROM Loans');
  return rows[0].n;
}

test('checkout returns recommendations and Borrowed copy; return restores Available', async () => {
  const token = await login();
  // A clean seed has 5 books; add one so 5 recs remain after excluding the scanned book.
  const seeded = await fetch(BASE + '/api/catalog', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ title: 'Circulation Rec Seed ' + Date.now(), author: 'QA', genre: 'Test', copies: 1 }),
  });
  assert.strictEqual(seeded.status, 200);

  const patronCode = 'P-0001';
  const copyCode = 'B-COPY-001';
  const out = await circulation(token, patronCode, copyCode, 'checkout');
  assert.strictEqual(out.status, 200, JSON.stringify(out.body));
  try {
    assert.deepStrictEqual(Object.keys(out.body).sort(), ['condition', 'loan', 'ms', 'recommendations']);
    assert.strictEqual(out.body.recommendations.length, 5);
    assert.strictEqual(typeof out.body.ms, 'number');
    assert.ok(out.body.loan && out.body.loan.id, 'loan row returned');
    assert.strictEqual(await copyStatus(copyCode), 'Borrowed');
  } finally {
    const back = await circulation(token, patronCode, copyCode, 'return');
    assert.strictEqual(back.status, 200, JSON.stringify(back.body));
    assert.ok(back.body.loan.returnAt, 'returnAt set on returned loan');
    assert.strictEqual(await copyStatus(copyCode), 'Available');
  }
});

test('invalid patron or copy returns 400 with no partial Loans row', async () => {
  const token = await login();
  const before = await loanCount();
  const badPatron = await circulation(token, 'P-NO-SUCH-PATRON', 'B-COPY-001', 'checkout');
  assert.strictEqual(badPatron.status, 400, JSON.stringify(badPatron.body));
  assert.strictEqual(typeof badPatron.body.error, 'string');
  const badCopy = await circulation(token, 'P-0001', 'NO-COPY-000', 'checkout');
  assert.strictEqual(badCopy.status, 400, JSON.stringify(badCopy.body));
  assert.strictEqual(typeof badCopy.body.error, 'string');
  assert.strictEqual(await loanCount(), before, 'no partial Loans rows after failed transactions');
  assert.strictEqual(await copyStatus('B-COPY-001'), 'Available');
});

test('GET recommendations returns unchanged shape', async () => {
  const token = await login();
  const r = await fetch(BASE + '/api/patrons/P-0001/recommendations', { headers: { Authorization: 'Bearer ' + token } });
  assert.strictEqual(r.status, 200);
  const d = await r.json();
  assert.deepStrictEqual(Object.keys(d).sort(), ['activeLoans', 'patron', 'recommendations']);
  assert.deepStrictEqual(d.patron, { code: 'P-0001', name: 'Ana Santos' });
  assert.ok(Array.isArray(d.activeLoans));
  assert.strictEqual(d.recommendations.length, 5);
});

test('GET loans and status filters return arrays', async () => {
  const token = await login();
  for (const suffix of ['', '?status=active', '?status=overdue']) {
    const r = await fetch(BASE + '/api/loans' + suffix, { headers: { Authorization: 'Bearer ' + token } });
    assert.strictEqual(r.status, 200);
    assert.ok(Array.isArray(await r.json()), 'loans' + suffix + ' is an array');
  }
});

async function freshCopy(token, label) {
  const r = await fetch(BASE + '/api/catalog', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ title: `Concurrency Seed ${label}-${Date.now()}`, author: 'QA', genre: 'Test', copies: 1 }),
  });
  if (r.status !== 200) assert.fail(`catalog seed failed: ${await r.text()}`);
  const body = await r.json();
  return { bookId: body.book.id, copyCode: body.copies[0].copyCode };
}
async function activeLoanCount(copyCode) {
  const pool = await getPool();
  const [rows] = await pool.query(
    'SELECT COUNT(*) AS n FROM Loans l JOIN BookCopies c ON c.id=l.copyId WHERE c.copyCode=? AND l.returnAt IS NULL',
    [copyCode]
  );
  return rows[0].n;
}
async function returnLogCount(copyCode, patronCode) {
  const pool = await getPool();
  const [rows] = await pool.query(
    "SELECT COUNT(*) AS n FROM Logs WHERE action='return' AND detail=?",
    [`${patronCode}/${copyCode}`]
  );
  return rows[0].n;
}
async function removeCopy(bookId, copyCode) {
  const pool = await getPool();
  await pool.query('DELETE FROM Loans WHERE copyId=(SELECT id FROM BookCopies WHERE copyCode=?)', [copyCode]);
  await pool.query('DELETE FROM BookCopies WHERE bookId=?', [bookId]);
  await pool.query('DELETE FROM Books WHERE id=?', [bookId]);
}

test('concurrent checkout of one copy has exactly one winner', async () => {
  const token = await login();
  const { bookId, copyCode } = await freshCopy(token, 'checkout-race');
  try {
    // The clean seed has exactly three patrons; P-0004 only exists after a
    // registration test, so it cannot be assumed here.
    const patrons = ['P-0001', 'P-0002', 'P-0003'];
    const results = await Promise.all(patrons.map((patronCode) => circulation(token, patronCode, copyCode, 'checkout')));
    assert.strictEqual(results.filter((r) => r.status === 200).length, 1, JSON.stringify(results));
    for (const r of results.filter((x) => x.status !== 200)) {
      assert.strictEqual(r.status, 400);
      assert.strictEqual(r.body.error, 'copy already borrowed');
    }
    assert.strictEqual(await activeLoanCount(copyCode), 1, 'duplicate active loan for one copy');
    assert.strictEqual(await copyStatus(copyCode), 'Borrowed');
    const winner = patrons[results.findIndex((r) => r.status === 200)];
    assert.strictEqual((await circulation(token, winner, copyCode, 'return')).status, 200);
    assert.strictEqual(await activeLoanCount(copyCode), 0);
  } finally {
    await removeCopy(bookId, copyCode);
  }
});

test('concurrent return of the same loan has exactly one winner', async () => {
  const token = await login();
  const { bookId, copyCode } = await freshCopy(token, 'return-race');
  const patronCode = 'P-0002';
  try {
    assert.strictEqual((await circulation(token, patronCode, copyCode, 'checkout')).status, 200);
    const logsBefore = await returnLogCount(copyCode, patronCode);
    const results = await Promise.all([
      circulation(token, patronCode, copyCode, 'return'),
      circulation(token, patronCode, copyCode, 'return'),
    ]);
    assert.strictEqual(results.filter((r) => r.status === 200).length, 1, JSON.stringify(results));
    for (const r of results.filter((x) => x.status !== 200)) {
      assert.strictEqual(r.status, 400);
      assert.strictEqual(r.body.error, 'no active loan for this pair');
    }
    assert.strictEqual(await activeLoanCount(copyCode), 0);
    assert.strictEqual(await copyStatus(copyCode), 'Available');
    assert.strictEqual(await returnLogCount(copyCode, patronCode), logsBefore + 1, 'duplicate return log');
  } finally {
    await removeCopy(bookId, copyCode);
  }
});

const { borrowLimitEnabled } = require('../../shared/policy.json');

test('borrowing limit allows exactly 3 concurrent checkouts for one patron', { skip: !borrowLimitEnabled && 'borrowLimitEnabled is false in shared/policy.json' }, async () => {
  const token = await login();
  const pool = await getPool();
  const reg = await fetch(BASE + '/api/patrons', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ name: 'Limit Test ' + Date.now() }),
  });
  assert.strictEqual(reg.status, 200);
  const patronCode = (await reg.json()).code;
  const copies = [];
  for (let i = 0; i < 4; i++) copies.push(await freshCopy(token, `limit-${i}`));
  try {
    const results = await Promise.all(copies.map((b) => circulation(token, patronCode, b.copyCode, 'checkout')));
    const granted = results.filter((r) => r.status === 200).length;
    assert.strictEqual(granted, 3, JSON.stringify(results));
    for (const r of results.filter((x) => x.status !== 200)) {
      assert.strictEqual(r.status, 400, JSON.stringify(r));
      assert.strictEqual(r.body.error, 'borrowing limit reached', JSON.stringify(r));
    }
    const [rows] = await pool.query(
      'SELECT COUNT(*) AS n FROM Loans l JOIN Patrons p ON p.id=l.patronId WHERE p.code=? AND l.returnAt IS NULL',
      [patronCode]
    );
    assert.strictEqual(rows[0].n, 3, 'patron exceeded the 3-title limit');
  } finally {
    for (const b of copies) {
      await circulation(token, patronCode, b.copyCode, 'return').catch(() => {});
      await removeCopy(b.bookId, b.copyCode);
    }
    await pool.query('DELETE FROM Loans WHERE patronId=(SELECT id FROM Patrons WHERE code=?)', [patronCode]);
    await pool.query('DELETE FROM Patrons WHERE code=?', [patronCode]);
    await pool.query('DELETE FROM Logs WHERE detail LIKE ?', [`${patronCode}/%`]);
  }
});
