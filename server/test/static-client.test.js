// One process can serve the built client and the API (library PC deployment).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'client-dist-'));
fs.mkdirSync(path.join(dist, 'assets'));
fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><title>SPA-MARKER</title>');
fs.writeFileSync(path.join(dist, 'assets', 'app-abc123.js'), 'console.log("asset-marker")');
process.env.CLIENT_DIST = dist;

const app = require('../app');
let server; let base;
test.before(async () => { await new Promise((r) => { server = app.listen(0, r); }); base = `http://127.0.0.1:${server.address().port}`; });
test.after(() => new Promise((r) => server.close(r)));

test('GET / serves the client index.html', async () => {
  const r = await fetch(base + '/');
  assert.strictEqual(r.status, 200);
  assert.match(await r.text(), /SPA-MARKER/);
  assert.match(r.headers.get('cache-control') || '', /no-cache|no-store/);
});

test('client routes fall back to index.html so a reload on /lookup works', async () => {
  for (const p of ['/lookup', '/public-books', '/desk', '/catalog/12']) {
    const r = await fetch(base + p);
    assert.strictEqual(r.status, 200, p);
    assert.match(await r.text(), /SPA-MARKER/, p);
  }
});

test('hashed assets are served with long-lived caching', async () => {
  const r = await fetch(base + '/assets/app-abc123.js');
  assert.strictEqual(r.status, 200);
  assert.match(await r.text(), /asset-marker/);
  assert.match(r.headers.get('cache-control') || '', /max-age=\d{6,}/);
});

test('unknown /api paths are still a JSON 404, not the client page', async () => {
  const r = await fetch(base + '/api/does-not-exist');
  assert.strictEqual(r.status, 404);
  assert.deepStrictEqual(await r.json(), { error: 'not found' });
});

test('the API keeps working beside the client (public catalog route exists)', async () => {
  const r = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
  assert.strictEqual(r.status, 400);
});
