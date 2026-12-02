'use strict';
const { getPool } = require('../db');

const FROM = 'FROM Loans l JOIN Patrons p ON p.id=l.patronId JOIN BookCopies c ON c.id=l.copyId JOIN Books b ON b.id=c.bookId';
const COLUMNS = 'l.*, p.code AS patronCode, p.name AS patronName, c.copyCode, b.id AS bookId, b.title, b.genre';

const STATUS_WHERE = {
  active: 'l.returnAt IS NULL',
  overdue: 'l.returnAt IS NULL AND l.dueAt < NOW()',
  returned: 'l.returnAt IS NOT NULL',
};

const escapeLike = (s) => s.replace(/[\\%_]/g, (m) => '\\' + m);

// Stable order (id tie-break) so offset paging never repeats or skips rows that share a timestamp.
async function listLoans({ status, q, limit, offset }) {
  const where = [];
  const params = [];
  if (STATUS_WHERE[status]) where.push(STATUS_WHERE[status]);
  if (q) {
    const like = `%${escapeLike(q)}%`;
    where.push('(p.code LIKE ? OR p.name LIKE ? OR b.title LIKE ? OR c.copyCode LIKE ?)');
    params.push(like, like, like, like);
  }
  const pool = await getPool();
  const [rows] = await pool.query(
    `SELECT ${COLUMNS} ${FROM} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY l.checkoutAt DESC, l.id DESC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  return rows;
}

async function loanSummary() {
  const pool = await getPool();
  const [[r]] = await pool.query(
    'SELECT COUNT(*) AS total, COALESCE(SUM(returnAt IS NULL),0) AS active, COALESCE(SUM(returnAt IS NULL AND dueAt < NOW()),0) AS overdue, COALESCE(SUM(returnAt IS NOT NULL),0) AS returned FROM Loans'
  );
  return { all: Number(r.total), active: Number(r.active), overdue: Number(r.overdue), returned: Number(r.returned) };
}

module.exports = { listLoans, loanSummary, FROM };
