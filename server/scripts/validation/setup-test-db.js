'use strict';
// Creates LibraryDB_test from the real schema + base seed (admin/staff1 accounts).
const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });
const mysql = require('mysql2/promise');
const { TEST_DB, assertTestDb } = require('./config');

const DB_DIR = path.join(__dirname, '..', '..', 'db');

function rewriteDbName(sql, name) {
  return sql.replace(/\bLibraryDB\b/g, name);
}

async function setupTestDb() {
  assertTestDb(TEST_DB);
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true,
  });
  try {
    await conn.query(`DROP DATABASE IF EXISTS \`${TEST_DB}\``);
    for (const file of ['schema.sql', 'seed.sql']) {
      const sql = rewriteDbName(fs.readFileSync(path.join(DB_DIR, file), 'utf8'), TEST_DB);
      await conn.query(sql);
    }
  } finally {
    await conn.end();
  }
}

module.exports = { rewriteDbName, setupTestDb };

if (require.main === module) {
  setupTestDb()
    .then(() => console.log(`${TEST_DB} created from schema.sql + seed.sql`))
    .catch((e) => { console.error(e.message); process.exitCode = 1; });
}
