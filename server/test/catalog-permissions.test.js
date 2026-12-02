// Policy: staff may add books; condition and other admin-only writes stay admin-only.
const test = require('node:test');
const assert = require('node:assert');

process.env.JWT_SECRET = 'permissions-test-secret';
const { signToken } = require('../security/token');

const dbPath = require.resolve('../db');
require.cache[dbPath] = {
  id: dbPath, filename: dbPath, loaded: true,
  exports: {
    getPool: async () => ({ query: async (sql) => { if (/FROM Users WHERE id=/.test(sql)) return [[{ role: 'staff', hash: 'h' }]]; return [[]]; } }),
    getTransaction: async () => { throw new Error('reached the handler'); },
  },
};
const app = require('../app');
let server; let base;
test.before(async () => { await new Promise((r) => { server = app.listen(0, r); }); base = `http://127.0.0.1:${server.address().port}`; });
test.after(() => new Promise((r) => server.close(r)));
const staff = signToken({ id: 2, role: 'staff', hash: 'h' });
const send = (method, p, body) => fetch(base + p, { method, headers: { 'content-type': 'application/json', authorization: 'Bearer ' + staff }, body: JSON.stringify(body) });

test('a staff account can add a book (the request reaches the handler, it is not a 403)', async () => {
  const r = await send('POST', '/api/catalog', { title: 'T', author: 'A', genre: 'G', copies: 1 });
  assert.notStrictEqual(r.status, 403);
  assert.strictEqual(r.status, 500); // our stub makes the handler fail after authorization
});

test('a staff account still cannot change a copy condition (admin only)', async () => {
  const r = await send('PATCH', '/api/copies/B-COPY-001/condition', { condition: 'Worn' });
  assert.strictEqual(r.status, 403);
});
