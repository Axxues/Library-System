const test = require('node:test');
const assert = require('node:assert');
const { getPool, getTransaction } = require('../db');

test.after(async () => {
  await getPool().end();
});

test('pool connects', async () => {
  const [rows] = await (await getPool()).query('SELECT 1 AS ok');
  assert.strictEqual(rows[0].ok, 1);
});

test('failed beginTransaction releases its connection', async () => {
  let released = 0;
  const pool = { getConnection: async () => ({
    beginTransaction: async () => { throw new Error('begin refused'); },
    release: () => { released += 1; },
  }) };
  await assert.rejects(getTransaction(pool), /begin refused/);
  assert.strictEqual(released, 1);
});

test('effective columns and defaults exist', async () => {
  const pool = await getPool();
  const [cols] = await pool.query(
    "SELECT TABLE_NAME, COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=?", [process.env.DB_NAME || 'LibraryDB']
  );
  // Windows MariaDB runs with lower_case_table_names=1, so information_schema
  // reports TABLE_NAME in lowercase; compare keys case-insensitively.
  const names = new Set(cols.map((c) => `${c.TABLE_NAME}.${c.COLUMN_NAME}`.toLowerCase()));
  for (const c of ['BookCopies.condition','BookCopies.conditionNote','Books.cover','Patrons.avatar','Users.totpSecret','Users.accent','Users.active']) {
    assert.ok(names.has(c.toLowerCase()), 'missing column ' + c);
  }
  const [checks] = await pool.query(
    "SELECT CHECK_CLAUSE FROM information_schema.CHECK_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=? AND CHECK_CLAUSE LIKE '%Damaged%'", [process.env.DB_NAME || 'LibraryDB']
  );
  assert.ok(checks.length >= 1, 'condition CHECK missing');
  const [patrons] = await pool.query('SELECT COUNT(*) AS n FROM Patrons');
  assert.ok(patrons[0].n >= 3, 'expected >=3 seeded patrons');
});
