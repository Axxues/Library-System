'use strict';
/*
 * Repairs copy status after manual SQL, a crash, or an interrupted import.
 * Usage: node scripts/reconcile.js [--fix]
 * Without --fix it only reports. Duplicate active loans and over-limit patrons
 * are reported but never auto-closed (that needs a human decision).
 */
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { getPool } = require('../db');
const { borrowLimit, borrowLimitEnabled } = require('../../shared/policy.json');

async function main() {
  const fix = process.argv.includes('--fix');
  const pool = await getPool();
  const [staleBorrowed] = await pool.query(
    "SELECT c.id, c.copyCode FROM BookCopies c LEFT JOIN Loans l ON l.copyId=c.id AND l.returnAt IS NULL WHERE c.status='Borrowed' AND l.id IS NULL"
  );
  const [staleAvailable] = await pool.query(
    "SELECT c.id, c.copyCode FROM BookCopies c JOIN Loans l ON l.copyId=c.id AND l.returnAt IS NULL WHERE c.status='Available'"
  );
  const [duplicates] = await pool.query(
    'SELECT copyId, COUNT(*) AS n FROM Loans WHERE returnAt IS NULL GROUP BY copyId HAVING n > 1'
  );
  const [overLimit] = borrowLimitEnabled
    ? await pool.query(
        'SELECT patronId, COUNT(*) AS n FROM Loans WHERE returnAt IS NULL GROUP BY patronId HAVING n > ?',
        [borrowLimit]
      )
    : [[]];

  const report = { staleBorrowed, staleAvailable, duplicates, overLimit };
  for (const [name, rows] of Object.entries(report)) console.log(`${name}: ${rows.length}`);
  if (duplicates.length || overLimit.length) {
    console.log('Manual review needed for duplicate active loans / over-limit patrons.');
  }

  if (!fix) {
    console.log('Dry run only. Re-run with --fix to repair copy statuses.');
    await pool.end();
    return;
  }
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    for (const c of staleBorrowed) {
      await conn.query("UPDATE BookCopies SET status='Available' WHERE id=? AND status='Borrowed' AND NOT EXISTS (SELECT 1 FROM Loans l WHERE l.copyId=? AND l.returnAt IS NULL)", [c.id, c.id]);
    }
    for (const c of staleAvailable) {
      await conn.query("UPDATE BookCopies SET status='Borrowed' WHERE id=? AND status='Available' AND EXISTS (SELECT 1 FROM Loans l WHERE l.copyId=? AND l.returnAt IS NULL)", [c.id, c.id]);
    }
    await conn.commit();
    console.log(`Repaired ${staleBorrowed.length + staleAvailable.length} copy status row(s).`);
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
    await pool.end();
  }
}

main().catch((e) => { console.error(e.message); process.exitCode = 1; });
