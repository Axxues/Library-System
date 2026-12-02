// Live-API test: only an admin can create staff accounts, and only with the staff role.
const test = require('node:test');
const assert = require('node:assert');
const { getPool } = require('../db');

const BASE = process.env.TEST_BASE || 'http://localhost:4000';
const stamp = Date.now();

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

const create = (token, body) =>
  fetch(BASE + '/api/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(body),
  });

test('an admin creates a staff account that can sign in, and the role is always staff', async () => {
  const admin = (await login('admin', 'admin123')).body.token;
  const username = 'newstaff' + stamp;
  const r = await create(admin, { username, password: 'secret12', role: 'admin' });
  assert.strictEqual(r.status, 200);
  const body = await r.json();
  assert.strictEqual(body.username, username);
  assert.strictEqual(body.role, 'staff', 'a requested admin role must be ignored');
  assert.strictEqual(body.hash, undefined, 'the password hash is never returned');

  const signIn = await login(username, 'secret12');
  assert.strictEqual(signIn.status, 200);
  assert.strictEqual(signIn.body.role, 'staff');

  const [[row]] = await (await getPool()).query('SELECT role, hash FROM Users WHERE username=?', [username]);
  assert.strictEqual(row.role, 'staff');
  assert.notStrictEqual(row.hash, 'secret12', 'the password is stored hashed');
  await (await getPool()).query('DELETE FROM Users WHERE username=?', [username]);
});

test('a staff account cannot create accounts, and an anonymous request is rejected', async () => {
  const staff = (await login('staff1', 'staff123')).body.token;
  const forbidden = await create(staff, { username: 'nope' + stamp, password: 'secret12' });
  assert.strictEqual(forbidden.status, 403);
  const anon = await fetch(BASE + '/api/users', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  assert.strictEqual(anon.status, 401);
  const [rows] = await (await getPool()).query('SELECT id FROM Users WHERE username=?', ['nope' + stamp]);
  assert.strictEqual(rows.length, 0);
});

test('bad input is a 400 and a taken username is a 409', async () => {
  const admin = (await login('admin', 'admin123')).body.token;
  const cases = [
    {},
    { username: 'ab', password: 'secret12' },
    { username: 'has space', password: 'secret12' },
    { username: 'x'.repeat(51), password: 'secret12' },
    { username: 'okname' + stamp, password: '123' },
    { username: 'okname' + stamp, password: 12345678 },
  ];
  for (const body of cases) {
    const r = await create(admin, body);
    assert.strictEqual(r.status, 400, JSON.stringify(body));
    assert.strictEqual(typeof (await r.json()).error, 'string');
  }
  const dup = await create(admin, { username: 'ADMIN', password: 'secret12' });
  assert.strictEqual(dup.status, 409);
  assert.deepStrictEqual(await dup.json(), { error: 'username already taken' });
});

test('only an admin can list accounts, and the list never exposes secrets', async () => {
  const admin = (await login('admin', 'admin123')).body.token;
  const staff = (await login('staff1', 'staff123')).body.token;
  const get = (token) => fetch(BASE + '/api/users', { headers: { Authorization: 'Bearer ' + token } });

  assert.strictEqual((await get(staff)).status, 403);
  assert.strictEqual((await fetch(BASE + '/api/users')).status, 401);

  const r = await get(admin);
  assert.strictEqual(r.status, 200);
  const rows = await r.json();
  assert.ok(Array.isArray(rows) && rows.length >= 2);
  assert.ok(rows.find((u) => u.username === 'admin' && u.role === 'admin'));
  assert.ok(rows.find((u) => u.username === 'staff1' && u.role === 'staff'));
  for (const u of rows) {
    assert.deepStrictEqual(Object.keys(u).sort(), ['active', 'avatar', 'email', 'firstName', 'id', 'lastName', 'role', 'username']);
  }
});

// Creates a throwaway staff account through the API and returns what the tests need to manage it.
async function makeStaff(admin, label) {
  const username = `${label}${stamp}`;
  const r = await create(admin, { username, password: 'secret12' });
  assert.strictEqual(r.status, 200);
  return { ...(await r.json()), password: 'secret12' };
}
const call = (token, method, path, body) =>
  fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: body ? JSON.stringify(body) : undefined,
  });

test('an admin can view and edit an account, and the edit never touches username, role or password', async () => {
  const admin = (await login('admin', 'admin123')).body.token;
  const staff = await makeStaff(admin, 'editme');
  try {
    const view = await call(admin, 'GET', '/api/users/' + staff.id);
    assert.strictEqual(view.status, 200);
    const v = await view.json();
    assert.strictEqual(v.username, staff.username);
    assert.strictEqual(v.hash, undefined);
    assert.strictEqual(v.totpSecret, undefined);

    const put = await call(admin, 'PUT', '/api/users/' + staff.id, {
      firstName: 'Ed', lastName: 'It', email: 'ed@it.test', phone: '123', addrCity: 'Sto. Tomas',
      avatar: 'data:image/jpeg;base64,AAA', username: 'hacked', role: 'admin', hash: 'x',
    });
    assert.strictEqual(put.status, 200);
    const after = await (await call(admin, 'GET', '/api/users/' + staff.id)).json();
    assert.strictEqual(after.firstName, 'Ed');
    assert.strictEqual(after.email, 'ed@it.test');
    assert.strictEqual(after.avatar, 'data:image/jpeg;base64,AAA');
    assert.strictEqual(after.username, staff.username, 'username is not editable here');
    assert.strictEqual(after.role, 'staff', 'role is not editable here');
    assert.strictEqual((await login(staff.username, 'secret12')).status, 200, 'password unchanged');

    assert.strictEqual((await call(admin, 'PUT', '/api/users/' + staff.id, { firstName: 'Only' })).status, 400);
    assert.strictEqual((await call(admin, 'PUT', '/api/users/' + staff.id, { firstName: 'A', lastName: 'B', avatar: 'x'.repeat(50001) })).status, 400);
    assert.strictEqual((await call(admin, 'GET', '/api/users/999999')).status, 404);
    assert.strictEqual((await call(admin, 'PUT', '/api/users/999999', { firstName: 'A', lastName: 'B' })).status, 404);

    const staffToken = (await login('staff1', 'staff123')).body.token;
    assert.strictEqual((await call(staffToken, 'GET', '/api/users/' + staff.id)).status, 403);
    assert.strictEqual((await call(staffToken, 'PUT', '/api/users/' + staff.id, { firstName: 'A', lastName: 'B' })).status, 403);
  } finally {
    await (await getPool()).query('DELETE FROM Users WHERE id=?', [staff.id]);
  }
});

test('disabling an account blocks sign-in and ends its open session; enabling restores it', async () => {
  const admin = (await login('admin', 'admin123')).body.token;
  const staff = await makeStaff(admin, 'disableme');
  try {
    const session = (await login(staff.username, staff.password)).body.token;
    assert.strictEqual((await call(session, 'GET', '/api/profile')).status, 200);

    const off = await call(admin, 'PATCH', `/api/users/${staff.id}/active`, { active: false });
    assert.strictEqual(off.status, 200);
    assert.strictEqual(Number((await off.json()).active), 0);

    const blocked = await login(staff.username, staff.password);
    assert.strictEqual(blocked.status, 403);
    assert.strictEqual(blocked.body.error, 'account disabled');
    assert.strictEqual((await call(session, 'GET', '/api/profile')).status, 401, 'the open session ends at once');
    const listed = await (await call(admin, 'GET', '/api/users')).json();
    assert.strictEqual(Number(listed.find((u) => u.id === staff.id).active), 0, 'a disabled account stays in the list');

    const on = await call(admin, 'PATCH', `/api/users/${staff.id}/active`, { active: true });
    assert.strictEqual(Number((await on.json()).active), 1);
    assert.strictEqual((await login(staff.username, staff.password)).status, 200);
  } finally {
    await (await getPool()).query('DELETE FROM Users WHERE id=?', [staff.id]);
  }
});

test('disable rules: not yourself, valid body, known account, admins only', async () => {
  const admin = (await login('admin', 'admin123')).body.token;
  const [[me]] = await (await getPool()).query("SELECT id FROM Users WHERE username='admin'");
  const self = await call(admin, 'PATCH', `/api/users/${me.id}/active`, { active: false });
  assert.strictEqual(self.status, 400);
  assert.deepStrictEqual(await self.json(), { error: 'you cannot disable your own account' });
  assert.strictEqual((await call(admin, 'PATCH', `/api/users/${me.id}/active`, { active: 'no' })).status, 400);
  assert.strictEqual((await call(admin, 'PATCH', '/api/users/999999/active', { active: false })).status, 404);
  const staffToken = (await login('staff1', 'staff123')).body.token;
  assert.strictEqual((await call(staffToken, 'PATCH', `/api/users/${me.id}/active`, { active: false })).status, 403);
});

test('an admin resets a staff password; the old one stops working and the open session ends', async () => {
  const admin = (await login('admin', 'admin123')).body.token;
  const staff = await makeStaff(admin, 'resetpw');
  try {
    const session = (await login(staff.username, staff.password)).body.token;
    assert.strictEqual((await call(session, 'GET', '/api/profile')).status, 200);

    const r = await call(admin, 'PATCH', `/api/users/${staff.id}/password`, { password: 'brandnew1' });
    assert.strictEqual(r.status, 200);
    assert.deepStrictEqual(await r.json(), { ok: true }, 'the response never echoes the password');

    assert.strictEqual((await login(staff.username, staff.password)).status, 401, 'the old password stops working');
    assert.strictEqual((await login(staff.username, 'brandnew1')).status, 200, 'the new password works');
    assert.strictEqual(
      (await call(session, 'GET', '/api/profile')).status,
      401,
      'the token issued before the change no longer matches the hash fingerprint'
    );
  } finally {
    await (await getPool()).query('DELETE FROM Users WHERE id=?', [staff.id]);
  }
});

test('password reset rules: length, known account, not yourself, admins only', async () => {
  const admin = (await login('admin', 'admin123')).body.token;
  const staff = await makeStaff(admin, 'pwrule');
  try {
    const path = `/api/users/${staff.id}/password`;
    assert.strictEqual((await call(admin, 'PATCH', path, { password: 'short' })).status, 400);
    assert.strictEqual((await call(admin, 'PATCH', path, { password: 'x'.repeat(73) })).status, 400);
    assert.strictEqual((await call(admin, 'PATCH', path, {})).status, 400);
    assert.strictEqual((await call(admin, 'PATCH', '/api/users/999999/password', { password: 'brandnew1' })).status, 404);

    const [[me]] = await (await getPool()).query("SELECT id FROM Users WHERE username='admin'");
    const self = await call(admin, 'PATCH', `/api/users/${me.id}/password`, { password: 'brandnew1' });
    assert.strictEqual(self.status, 400, 'an admin must use the current-password form for their own account');
    assert.strictEqual((await login('admin', 'admin123')).status, 200, 'the admin password is untouched');

    const staffToken = (await login(staff.username, staff.password)).body.token;
    assert.strictEqual((await call(staffToken, 'PATCH', path, { password: 'brandnew1' })).status, 403);
    assert.strictEqual((await login(staff.username, staff.password)).status, 200, 'a refused attempt changes nothing');
  } finally {
    await (await getPool()).query('DELETE FROM Users WHERE id=?', [staff.id]);
  }
});
