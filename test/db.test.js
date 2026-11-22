const test = require('node:test');
const assert = require('node:assert');
const { getPool } = require('../server/db');

test.after(async () => {
  await getPool().end();
});

test('pool connects', async () => {
  const [rows] = await (await getPool()).query('SELECT 1 AS ok');
  assert.strictEqual(rows[0].ok, 1);
});
