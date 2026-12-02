const router = require('express').Router();
const auth = require('../middleware/auth');
const { requireRole } = require('../middleware/auth');
const { getPool } = require('../db');
const { isPoolBusy } = require('../errors');
const { splitGenres } = require('../ml/genres');

const MAX_NAME = 40;

async function listWithCounts(pool) {
  const [genres] = await pool.query('SELECT id, name FROM Genres ORDER BY name');
  const [books] = await pool.query('SELECT genre FROM Books');
  const counts = new Map();
  for (const b of books) {
    for (const g of splitGenres(b.genre)) {
      const key = g.toLowerCase();
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  return genres.map((g) => ({ id: g.id, name: g.name, books: counts.get(g.name.toLowerCase()) || 0 }));
}

router.get('/', auth, async (req, res) => {
  try {
    res.json(await listWithCounts(await getPool()));
  } catch (e) {
    if (isPoolBusy(e)) return res.status(503).json({ error: 'server busy, try again' });
    res.status(500).json({ error: 'could not load genres' });
  }
});

router.post('/', auth, async (req, res) => {
  const name = String((req.body || {}).name ?? '').trim().replace(/\s+/g, ' ');
  if (!name) return res.status(400).json({ error: 'genre name required' });
  if (name.includes(',')) return res.status(400).json({ error: 'genre name cannot contain commas' });
  if (name.length > MAX_NAME) return res.status(400).json({ error: `genre name must be ${MAX_NAME} characters or fewer` });
  try {
    const pool = await getPool();
    const [existing] = await pool.query('SELECT id FROM Genres WHERE name = ?', [name]);
    if (existing.length) return res.status(409).json({ error: 'that genre already exists' });
    const [r] = await pool.query('INSERT INTO Genres (name) VALUES (?)', [name]);
    res.json({ id: r.insertId, name, books: 0 });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY' || e.errno === 1062) return res.status(409).json({ error: 'that genre already exists' });
    if (isPoolBusy(e)) return res.status(503).json({ error: 'server busy, try again' });
    res.status(500).json({ error: 'could not add genre' });
  }
});

// Management write: admin only, and only while no book uses the genre.
router.delete('/:id', auth, requireRole('admin'), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'bad id' });
  try {
    const pool = await getPool();
    const list = await listWithCounts(pool);
    const genre = list.find((g) => g.id === id);
    if (!genre) return res.status(404).json({ error: 'genre not found' });
    if (genre.books > 0) return res.status(409).json({ error: 'genre is used by books and cannot be removed' });
    await pool.query('DELETE FROM Genres WHERE id = ?', [id]);
    res.json({ ok: true });
  } catch (e) {
    if (isPoolBusy(e)) return res.status(503).json({ error: 'server busy, try again' });
    res.status(500).json({ error: 'could not remove genre' });
  }
});

module.exports = router;
