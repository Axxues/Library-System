// Live-API test: notifications are derived from current data, not a stored list.
const test = require('node:test');
const assert = require('node:assert');
const { getPool } = require('../db');

const BASE = process.env.TEST_BASE || 'http://localhost:4000';
let token;

async function getNotifications(auth = token) {
  const r = await fetch(BASE + '/api/notifications', {
    headers: auth ? { Authorization: 'Bearer ' + auth } : {},
  });
  return { status: r.status, body: await r.json() };
}

test.before(async () => {
  const r = await (
    await fetch(BASE + '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin', password: 'admin123' }),
    })
  ).json();
  token = r.token;
});

test.after(async () => {
  await getPool().end();
});

test('notifications need a session', async () => {
  assert.strictEqual((await getNotifications(null)).status, 401);
});

test('the payload has the two sections the panel renders', async () => {
  const { status, body } = await getNotifications();
  assert.strictEqual(status, 200);
  assert.ok(Array.isArray(body.needsAction));
  assert.ok(Array.isArray(body.groups));
  assert.strictEqual(typeof body.total, 'number');
  for (const a of body.needsAction) {
    assert.ok(a.id && a.title && a.label && a.to, 'each action needs id, title, label and a link');
  }
  for (const g of body.groups) {
    assert.ok(g.label && Array.isArray(g.items));
    for (const i of g.items) assert.ok(i.id && i.title, 'each item needs a stable id and a title');
  }
});

test('an overdue loan appears as an action and disappears when it is cleared', async () => {
  const pool = await getPool();
  const [[copy]] = await pool.query(
    'SELECT c.id, c.copyCode FROM BookCopies c WHERE c.archivedAt IS NULL AND NOT EXISTS (SELECT 1 FROM Loans l WHERE l.copyId=c.id AND l.returnAt IS NULL) LIMIT 1'
  );
  const [[patron]] = await pool.query('SELECT id FROM Patrons ORDER BY id LIMIT 1');
  assert.ok(copy && patron, 'needs one free copy and one patron to build a fixture');

  const before = (await getNotifications()).body;
  const hadOverdue = before.needsAction.some((a) => a.id === 'overdue');

  const [ins] = await pool.query(
    'INSERT INTO Loans (patronId, copyId, checkoutAt, dueAt, returnAt) VALUES (?,?,?,?,NULL)',
    [patron.id, copy.id, new Date(Date.now() - 30 * 864e5), new Date(Date.now() - 20 * 864e5)]
  );
  try {
    const during = (await getNotifications()).body;
    const action = during.needsAction.find((a) => a.id === 'overdue');
    assert.ok(action, 'an overdue loan must surface as a needs-action item');
    assert.match(action.title, /overdue/i);
    assert.strictEqual(action.to, '/loans?status=overdue');

    await pool.query('UPDATE Loans SET returnAt=NOW() WHERE id=?', [ins.insertId]);
    const after = (await getNotifications()).body;
    if (!hadOverdue) {
      assert.ok(!after.needsAction.some((a) => a.id === 'overdue'), 'returning the copy clears the action');
    }
  } finally {
    await pool.query('DELETE FROM Loans WHERE id=?', [ins.insertId]);
  }
});

test('circulation activity is reported from the log, newest first', async () => {
  const { body } = await getNotifications();
  const group = body.groups.find((g) => g.label === 'Circulation');
  if (!group) return; // a fresh database has no activity yet, which is a valid state
  assert.ok(group.items.length <= 8);
  const times = group.items.map((i) => new Date(i.at).getTime());
  for (let i = 1; i < times.length; i += 1) {
    assert.ok(times[i - 1] >= times[i], 'items must be newest first');
  }
});
