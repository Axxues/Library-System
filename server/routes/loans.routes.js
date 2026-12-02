const router = require('express').Router();
const auth = require('../middleware/auth');
const { getPool } = require('../db');

router.get('/', auth, async (req, res) => {
  const pool = await getPool();
  const where = req.query.status === 'overdue' ? 'WHERE l.returnAt IS NULL AND l.dueAt < NOW()' : req.query.status === 'active' ? 'WHERE l.returnAt IS NULL' : '';
  const [rows] = await pool.query(`SELECT l.*, p.code AS patronCode, p.name AS patronName, c.copyCode, b.id AS bookId, b.title, b.genre FROM Loans l JOIN Patrons p ON p.id=l.patronId JOIN BookCopies c ON c.id=l.copyId JOIN Books b ON b.id=c.bookId ${where} ORDER BY l.checkoutAt DESC`);
  res.json(rows);
});

module.exports = router;
