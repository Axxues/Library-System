// Without a built client the API behaves exactly as before.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
process.env.CLIENT_DIST = path.join(__dirname, 'no-such-dist');
const app = require('../app');

test('with no client build, / is a JSON 404', async () => {
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  try {
    const r = await fetch(`http://127.0.0.1:${server.address().port}/`);
    assert.strictEqual(r.status, 404);
    assert.deepStrictEqual(await r.json(), { error: 'not found' });
  } finally { await new Promise((r) => server.close(r)); }
});
