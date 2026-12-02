// Regression: when the DB pool queue is full (ER_POOL_QUEUE_LIMIT) the API must answer
// 503 "server busy" - never 401 (which logs staff out) or a generic 500.
const test = require('node:test');
const assert = require('node:assert');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'pool-busy-test-secret';
const busy = () => Object.assign(new Error('Queue limit reached.'), { code: 'ER_POOL_QUEUE_LIMIT' });
let failWith = busy;
let authOk = false; // when true the auth lookup succeeds and only later queries fail

const dbPath = require.resolve('../db');
require.cache[dbPath] = {
  id: dbPath, filename: dbPath, loaded: true,
  exports: {
    getPool: async () => ({
      query: async (sql) => {
        if (authOk && /FROM Users WHERE id=/.test(sql)) return [[{ role: 'admin', hash: 'h' }]];
        throw failWith();
      },
    }),
    getTransaction: async () => { throw failWith(); },
  },
};

const app = require('../app');
let server;
let base;
test.before(async () => {
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => new Promise((resolve) => server.close(resolve)));

const get = async (p, headers = {}) => {
  const r = await fetch(base + p, { headers });
  return { status: r.status, body: await r.json() };
};

test('auth middleware: pool queue full is 503 server busy, not 401', async () => {
  const token = jwt.sign({ id: 1, pv: 'x' }, process.env.JWT_SECRET);
  const r = await get('/api/catalog', { authorization: 'Bearer ' + token });
  assert.deepStrictEqual([r.status, r.body.error], [503, 'server busy, try again']);
});

test('auth middleware: a bad token is still 401', async () => {
  const r = await get('/api/catalog', { authorization: 'Bearer not-a-token' });
  assert.strictEqual(r.status, 401);
});

test('auth middleware: an unrelated database error is 500, not a fake login failure', async () => {
  failWith = () => Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });
  const token = jwt.sign({ id: 1, pv: 'x' }, process.env.JWT_SECRET);
  const r = await get('/api/catalog', { authorization: 'Bearer ' + token });
  failWith = busy;
  assert.strictEqual(r.status, 500);
});

test('kiosk recommendations: pool queue full is 503 server busy', async () => {
  const r = await get('/api/patrons/P-0001/recommendations');
  assert.deepStrictEqual([r.status, r.body.error], [503, 'server busy, try again']);
});

test('public catalog: pool queue full is 503 server busy', async () => {
  const r = await get('/api/catalog/public');
  assert.deepStrictEqual([r.status, r.body.error], [503, 'server busy, try again']);
});

const { signToken } = require('../security/token');
const post = async (p, body) => {
  const token = signToken({ id: 1, role: 'admin', hash: 'h' });
  const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};

test('circulation: pool queue full is 503 server busy', async () => {
  authOk = true;
  const r = await post('/api/circulation', { patronCode: 'P-0001', copyCode: 'B-COPY-001', action: 'checkout' });
  authOk = false;
  assert.deepStrictEqual([r.status, r.body.error], [503, 'server busy, try again']);
});

test('add book: pool queue full is 503 server busy', async () => {
  authOk = true;
  const r = await post('/api/catalog', { title: 'T', author: 'A', genre: 'G', copies: 1 });
  authOk = false;
  assert.deepStrictEqual([r.status, r.body.error], [503, 'server busy, try again']);
});

test('register patron: pool queue full is 503 server busy', async () => {
  authOk = true;
  const r = await post('/api/patrons', { name: 'Ana Test' });
  authOk = false;
  assert.deepStrictEqual([r.status, r.body.error], [503, 'server busy, try again']);
});

test('login: pool queue full is 503 server busy', async () => {
  const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'admin', password: 'admin123' }) });
  assert.strictEqual(r.status, 503);
});