const router = require('express').Router();
const auth = require('../middleware/auth');
const { getPool } = require('../db');

// A bounded page keeps a long-lived library from dumping its whole loan table
// into one response. Callers can page with ?limit=&offset=.
const DEFAULT_LIMIT = 500;
const MAX_LIMIT = 1000;

router.get('/', auth, async (req, res) => {
  const rawLimit = Number(req.query.limit ?? DEFAULT_LIMIT);
  const rawOffset = Number(req.query.offset ?? 0);
  if (!Number.isInteger(rawLimit) || rawLimit < 1 || rawLimit > MAX_LIMIT) {
    return res.status(400).json({ error: `limit must be 1-${MAX_LIMIT}` });
  }
  if (!Number.isInteger(rawOffset) || rawOffset < 0) return res.status(400).json({ error: 'offset must be 0 or more' });

  const pool = await getPool();
  const where = req.query.status === 'overdue' ? 'WHERE l.returnAt IS NULL AND l.dueAt < NOW()' : req.query.status === 'active' ? 'WHERE l.returnAt IS NULL' : '';
  const [rows] = await pool.query(
    `SELECT l.*, p.code AS patronCode, p.name AS patronName, c.copyCode, b.id AS bookId, b.title, b.genre FROM Loans l JOIN Patrons p ON p.id=l.patronId JOIN BookCopies c ON c.id=l.copyId JOIN Books b ON b.id=c.bookId ${where} ORDER BY l.checkoutAt DESC LIMIT ? OFFSET ?`,
    [rawLimit, rawOffset]
  );
  res.json(rows);
});

module.exports = router;
