const router = require('express').Router();
const auth = require('../middleware/auth');
const { requireRole } = require('../middleware/auth');
const { getPool } = require('../db');
const { createBook } = require('../services/catalog.service');

router.get('/', auth, async (req, res) => {
  const pool = await getPool();
  const [rows] = await pool.query('SELECT b.id, b.title, b.author, b.genre, b.cover, c.copyCode, c.status, c.`condition`, c.conditionNote FROM Books b LEFT JOIN BookCopies c ON c.bookId=b.id ORDER BY b.title');
  res.json(rows);
});

router.post('/', auth, requireRole('admin'), async (req, res) => {
  const { title, author, genre, classification, copies, cover } = req.body || {};
  if (!title || !author || !genre) return res.status(400).json({ error: 'title, author, genre required' });
  if (cover !== undefined && cover !== null && (typeof cover !== 'string' || !cover.startsWith('data:image/') || cover.length > 200000)) return res.status(400).json({ error: 'cover must be an image under ~150KB' });
  const n = Number(copies);
  if (!Number.isInteger(n) || n < 1 || n > 50) return res.status(400).json({ error: 'copies must be 1-50' });

  try {
    const result = await createBook({ title, author, genre, classification, copies: n, cover });
    res.json(result);
  } catch {
    res.status(500).json({ error: 'could not allocate copy codes' });
  }
});

module.exports = router;
