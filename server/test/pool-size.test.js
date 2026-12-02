// Pool sizing: enough headroom that a handful of concurrent desks and kiosks are never shed.
const test = require('node:test');
const assert = require('node:assert');

test('pool allows 25 connections and a 100-deep queue (fail fast beyond that)', async () => {
  const { getPool } = require('../db');
  const pool = getPool();
  try {
    assert.strictEqual(pool.pool.config.connectionLimit, 25);
    assert.strictEqual(pool.pool.config.queueLimit, 100);
  } finally {
    await pool.end();
  }
});
