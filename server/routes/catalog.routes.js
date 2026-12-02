const router = require('express').Router();
const { isPoolBusy } = require('../errors');

// ── PUBLIC CATALOG ──────────────────────────────────────────────
// Read-only, unauthenticated access to book metadata for kiosk/public use.
router.get('/public', async (req, res) => {
  try {
    const pool = await getPool();
    const [rows] = await pool.query(
      'SELECT b.id, b.title, b.author, b.genre, b.classification, ' + COVER_URL + ', c.status FROM Books b LEFT JOIN BookCopies c ON c.bookId=b.id AND c.archivedAt IS NULL WHERE b.archivedAt IS NULL ORDER BY b.title'
    );
    res.json(rows);
  } catch (e) {
    if (isPoolBusy(e)) return res.status(503).json({ error: 'server busy, try again' });
    res.status(500).json({ error: 'could not load catalog' });
  }
});
const auth = require('../middleware/auth');
const { requireRole } = require('../middleware/auth');
const { getPool } = require('../db');
const { createBook, updateBook, archiveBook, unarchiveBook, addCopies } = require('../services/catalog.service');
const { normalizeGenres, splitGenres } = require('../ml/genres');
const { sendDataUrlImage } = require('../media');

// Lists carry a short, content-hashed URL instead of the cover data itself.
const COVER_URL = "IF(b.cover IS NULL, NULL, CONCAT('/api/catalog/', b.id, '/cover?v=', CRC32(b.cover))) AS coverUrl";

// Covers are not sensitive and the public lookup page shows them, so this one is open.
router.get('/:id/cover', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'invalid book id' });
  try {
    const pool = await getPool();
    const [rows] = await pool.query('SELECT cover FROM Books WHERE id=?', [id]);
    if (!rows[0] || !rows[0].cover) return res.status(404).json({ error: 'no cover' });
    sendDataUrlImage(res, rows[0].cover, 'public, max-age=31536000, immutable');
  } catch (e) {
    if (isPoolBusy(e)) return res.status(503).json({ error: 'server busy, try again' });
    res.status(500).json({ error: 'could not load cover' });
  }
});

// One title with its full cover data, for the edit form.
router.get('/:id', auth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'invalid book id' });
  try {
    const pool = await getPool();
    const [rows] = await pool.query('SELECT id, title, author, genre, classification, cover FROM Books WHERE id=?', [id]);
    if (!rows[0]) return res.status(404).json({ error: 'unknown book' });
    res.json(rows[0]);
  } catch (e) {
    if (isPoolBusy(e)) return res.status(503).json({ error: 'server busy, try again' });
    res.status(500).json({ error: 'could not load book' });
  }
});

// ?archived=1 lists archived titles instead of the live catalog (admins only).
router.get('/', auth, (req, res, next) => (req.query.archived ? requireRole('admin')(req, res, next) : next()), async (req, res) => {
  const pool = await getPool();
  const archivedFilter = req.query.archived ? 'IS NOT NULL' : 'IS NULL';
  const [rows] = await pool.query('SELECT b.id, b.title, b.author, b.genre, b.classification, ' + COVER_URL + ', c.copyCode, c.status, c.`condition`, c.conditionNote FROM Books b LEFT JOIN BookCopies c ON c.bookId=b.id AND c.archivedAt IS NULL WHERE b.archivedAt ' + archivedFilter + ' ORDER BY b.title');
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

router.put('/:id', auth, async (req, res) => {
  const { title, author, classification, cover } = req.body || {};
  const genre = normalizeGenres((req.body || {}).genre);
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'invalid book id' });
  if (!title || !author || !genre) return res.status(400).json({ error: 'title, author, genre required' });
  if (splitGenres(genre).length > 8 || genre.length > 255) return res.status(400).json({ error: 'at most 8 genres, 255 characters in total' });
  if (cover !== undefined && cover !== null && (typeof cover !== 'string' || !cover.startsWith('data:image/') || cover.length > 200000)) return res.status(400).json({ error: 'cover must be an image under ~150KB' });

  try {
    const book = await updateBook(id, { title, author, genre, classification, cover });
    if (!book) return res.status(404).json({ error: 'unknown book' });
    res.json(book);
  } catch (e) {
    if (isPoolBusy(e)) return res.status(503).json({ error: 'server busy, try again' });
    res.status(500).json({ error: 'could not update book' });
  }
});

router.post('/:id/archive', auth, requireRole('admin'), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'invalid book id' });
  try {
    const r = await archiveBook(id);
    if (r.notFound) return res.status(404).json({ error: 'unknown book' });
    if (r.onLoan) return res.status(409).json({ error: 'A copy of this book is on loan. Check it in before archiving.' });
    res.json({ id, archived: true });
  } catch (e) {
    if (isPoolBusy(e)) return res.status(503).json({ error: 'server busy, try again' });
    res.status(500).json({ error: 'could not archive book' });
  }
});

// Archived copies of one title (admins only), so they can be restored.
router.get('/:id/archived-copies', auth, requireRole('admin'), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'invalid book id' });
  try {
    const pool = await getPool();
    const [rows] = await pool.query('SELECT copyCode, `condition`, conditionNote, archivedAt FROM BookCopies WHERE bookId=? AND archivedAt IS NOT NULL ORDER BY copyCode', [id]);
    res.json(rows);
  } catch (e) {
    if (isPoolBusy(e)) return res.status(503).json({ error: 'server busy, try again' });
    res.status(500).json({ error: 'could not load archived copies' });
  }
});

router.post('/:id/copies', auth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'invalid book id' });
  const n = req.body && req.body.count !== undefined ? Number(req.body.count) : 1;
  if (!Number.isInteger(n) || n < 1 || n > 50) return res.status(400).json({ error: 'count must be 1-50' });
  try {
    const copies = await addCopies(id, n);
    if (!copies) return res.status(404).json({ error: 'unknown book' });
    res.json({ copies });
  } catch (e) {
    if (isPoolBusy(e)) return res.status(503).json({ error: 'server busy, try again' });
    res.status(500).json({ error: 'could not allocate copy codes' });
  }
});

router.post('/:id/unarchive', auth, requireRole('admin'), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'invalid book id' });
  try {
    if (!(await unarchiveBook(id))) return res.status(404).json({ error: 'unknown or not archived' });
    res.json({ id, archived: false });
  } catch (e) {
    if (isPoolBusy(e)) return res.status(503).json({ error: 'server busy, try again' });
    res.status(500).json({ error: 'could not unarchive book' });
  }
});

module.exports = router;
