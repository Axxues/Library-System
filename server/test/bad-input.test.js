// Regression: bad input must be rejected with a 4xx, and unexpected failures must not be
// reported as client errors (400). Uses a stubbed DB, so no database is needed.
const test = require('node:test');
const assert = require('node:assert');

process.env.JWT_SECRET = 'bad-input-test-secret';
const { signToken } = require('../security/token');

const dbPath = require.resolve('../db');
require.cache[dbPath] = {
  id: dbPath, filename: dbPath, loaded: true,
  exports: {
    getPool: async () => ({
      query: async (sql) => {
        if (/FROM Users WHERE id=/.test(sql)) return [[{ role: 'admin', hash: 'h' }]];
        throw new Error('db should not be reached for invalid input');
      },
    }),
    getTransaction: async () => { throw new Error('boom: unexpected failure'); },
  },
};

const app = require('../app');
let server;
let base;
test.before(async () => { await new Promise((r) => { server = app.listen(0, r); }); base = `http://127.0.0.1:${server.address().port}`; });
test.after(() => new Promise((r) => server.close(r)));

const token = signToken({ id: 1, role: 'admin', hash: 'h' });
const call = async (method, p, body, auth = false) => {
  const r = await fetch(base + p, {
    method,
    headers: { 'content-type': 'application/json', ...(auth ? { authorization: 'Bearer ' + token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: r.status, body: await r.json() };
};

test('a malformed percent-escape in the URL is a 400, not a 500', async () => {
  const r = await call('GET', '/api/patrons/%E0%A4%A/recommendations');
  assert.strictEqual(r.status, 400);
});

test('login with a non-string password is a 400', async () => {
  assert.strictEqual((await call('POST', '/api/auth/login', { username: 'admin', password: 123 })).status, 400);
});

test('login with an array username is a 400', async () => {
  assert.strictEqual((await call('POST', '/api/auth/login', { username: ['a', 'b'], password: 'x' })).status, 400);
});

test('circulation with an array patronCode is a 400', async () => {
  const r = await call('POST', '/api/circulation', { patronCode: ['a', 'b'], copyCode: 'x', action: 'checkout' }, true);
  assert.strictEqual(r.status, 400);
});

test('circulation answers 500, not 400, when an unexpected error occurs', async () => {
  const r = await call('POST', '/api/circulation', { patronCode: 'P-0001', copyCode: 'B-COPY-001', action: 'checkout' }, true);
  assert.strictEqual(r.status, 500);
});
