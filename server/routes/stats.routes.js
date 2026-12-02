const router = require('express').Router();
const auth = require('../middleware/auth');
const { getPool } = require('../db');
const { listLoans, loanSummary, FROM } = require('../services/loans.service');

// Dashboard figures computed in the database over ALL loans, so they stay correct at any scale.
router.get('/overview', auth, async (req, res) => {
  const pool = await getPool();
  const now = new Date();
  const since = new Date(now.getFullYear(), now.getMonth() - 7, 1);

  const one = async (sql, params) => (await pool.query(sql, params))[0];
  const top = async (expr) => {
    const [rows] = await pool.query(`SELECT ${expr} AS v, COUNT(*) AS n ${FROM} GROUP BY ${expr} ORDER BY n DESC, v LIMIT 1`);
    return rows[0] ? rows[0].v : 'None';
  };

  const [titles] = await one('SELECT COUNT(*) AS n FROM Books WHERE archivedAt IS NULL');
  const [copies] = await one("SELECT COUNT(*) AS n, COALESCE(SUM(status='Available'),0) AS available FROM BookCopies WHERE archivedAt IS NULL");
  const [od] = await one('SELECT COUNT(DISTINCT patronId) AS n FROM Loans WHERE returnAt IS NULL AND dueAt < NOW()');
  const summary = await loanSummary();
  const monthRows = await one('SELECT YEAR(checkoutAt) AS y, MONTH(checkoutAt) AS m, COUNT(*) AS n FROM Loans WHERE checkoutAt >= ? GROUP BY y, m', [since]);
  const byMonth = new Map(monthRows.map((r) => [`${r.y}-${r.m - 1}`, Number(r.n)]));
  const trend = Array.from({ length: 8 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (7 - i), 1);
    const key = `${d.getFullYear()}-${d.getMonth()}`;
    return { key, year: d.getFullYear(), month: d.getMonth(), n: byMonth.get(key) || 0 };
  });
  const popular = (await one(`SELECT b.title, b.genre, COUNT(*) AS n ${FROM} GROUP BY b.id, b.title, b.genre ORDER BY n DESC, b.title LIMIT 3`))
    .map((r) => ({ title: r.title, genre: r.genre, n: Number(r.n) }));

  res.json({
    catalog: { titles: Number(titles.n), copies: Number(copies.n), available: Number(copies.available) },
    loans: { total: summary.all, active: summary.active, overdue: summary.overdue, returned: summary.returned, overduePatrons: Number(od.n) },
    trend,
    insights: { genre: await top('b.genre'), title: await top('b.title'), reader: await top('p.name') },
    popular,
    recent: await listLoans({ limit: 6, offset: 0 }),
    overdue: await listLoans({ status: 'overdue', limit: 4, offset: 0 }),
  });
});

module.exports = router;
