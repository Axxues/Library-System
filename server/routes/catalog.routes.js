const router = require('express').Router();
const { isPoolBusy } = require('../errors');

// ── PUBLIC CATALOG ──────────────────────────────────────────────
// Read-only, unauthenticated access to book metadata for kiosk/public use.
router.get('/public', async (req, res) => {
  try {
    const pool = await getPool();
    const [rows] = await pool.query(
      'SELECT b.id, b.title, b.author, b.genre, b.classification, b.cover, c.status FROM Books b LEFT JOIN BookCopies c ON c.bookId=b.id ORDER BY b.title'
    );
    res.json(rows);
  } catch (e) {
    if (isPoolBusy(e)) return res.status(503).json({ error: 'server busy, try again' });
    res.status(500).json({ error: 'could not load catalog' });
  }
});
const auth = require('../middleware/auth');
const { getPool } = require('../db');
const { createBook } = require('../services/catalog.service');
const { normalizeGenres, splitGenres } = require('../ml/genres');

router.get('/', auth, async (req, res) => {
  const pool = await getPool();
  const [rows] = await pool.query('SELECT b.id, b.title, b.author, b.genre, b.classification, b.cover, c.copyCode, c.status, c.`condition`, c.conditionNote FROM Books b LEFT JOIN BookCopies c ON c.bookId=b.id ORDER BY b.title');
  res.json(rows);
});

router.post('/', auth, async (req, res) => {
  const { title, author, classification, copies, cover } = req.body || {};
  const genre = normalizeGenres((req.body || {}).genre);
  if (!title || !author || !genre) return res.status(400).json({ error: 'title, author, genre required' });
  if (splitGenres(genre).length > 8 || genre.length > 255) return res.status(400).json({ error: 'at most 8 genres, 255 characters in total' });
  if (cover !== undefined && cover !== null && (typeof cover !== 'string' || !cover.startsWith('data:image/') || cover.length > 200000)) return res.status(400).json({ error: 'cover must be an image under ~150KB' });
  const n = Number(copies);
  if (!Number.isInteger(n) || n < 1 || n > 50) return res.status(400).json({ error: 'copies must be 1-50' });

  try {
    const result = await createBook({ title, author, genre, classification, copies: n, cover });
    res.json(result);
  } catch (e) {
    if (isPoolBusy(e)) return res.status(503).json({ error: 'server busy, try again' });
    res.status(500).json({ error: 'could not allocate copy codes' });
  }
});

module.exports = router;
