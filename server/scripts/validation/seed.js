'use strict';
// Loads a generated dataset into LibraryDB_test (explicit ids, one transaction).
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });
const mysql = require('mysql2/promise');
const { TEST_DB, assertTestDb } = require('./config');
const { setupTestDb } = require('./setup-test-db');
const { generateDataset } = require('./seed-data');

async function insertChunks(conn, sql, rows) {
  for (let i = 0; i < rows.length; i += 500) await conn.query(sql, [rows.slice(i, i + 500)]);
}

async function insertDataset(pool, ds) {
  const [[{ db }]] = await pool.query('SELECT DATABASE() AS db');
  assertTestDb(db);
  const conn = pool.getConnection ? await pool.getConnection() : pool;
  try {
    await conn.beginTransaction();
    await insertChunks(conn, 'INSERT INTO Books (id, title, author, genre, classification) VALUES ?',
      ds.books.map((b) => [b.id, b.title, b.author, b.genre, b.classification]));
    await insertChunks(conn, "INSERT INTO BookCopies (id, copyCode, bookId, status) VALUES ?",
      ds.copies.map((c) => [c.id, c.copyCode, c.bookId, 'Available']));
    await insertChunks(conn, 'INSERT INTO Patrons (id, code, name, contact) VALUES ?',
      ds.patrons.map((p) => [p.id, p.code, p.name, `${p.code.toLowerCase()}@example.com`]));
    await insertChunks(conn, 'INSERT INTO Loans (id, patronId, copyId, checkoutAt, dueAt, returnAt) VALUES ?',
      ds.loans.map((l) => [l.id, l.patronId, l.copyId, l.checkoutAt, l.dueAt, l.returnAt]));
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    if (conn.release) conn.release();
  }
}

module.exports = { insertDataset };

if (require.main === module) {
  (async () => {
    await setupTestDb();
    const pool = mysql.createPool({
      host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD || '', database: TEST_DB,
    });
    const ds = generateDataset();
    await insertDataset(pool, ds);
    const [[row]] = await pool.query('SELECT (SELECT COUNT(*) FROM Books) books, (SELECT COUNT(*) FROM BookCopies) copies, (SELECT COUNT(*) FROM Patrons) patrons, (SELECT COUNT(*) FROM Loans) loans');
    console.log(`${TEST_DB} seeded:`, JSON.stringify(row));
    await pool.end();
  })().catch((e) => { console.error(e); process.exitCode = 1; });
}
