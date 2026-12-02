const router = require('express').Router();
const auth = require('../middleware/auth');
const { requireRole } = require('../middleware/auth');
const { getPool } = require('../db');

router.patch('/:code/condition', auth, requireRole('admin'), async (req, res) => {
  const { condition, note } = req.body || {};
  if (condition !== 'Good' && condition !== 'Worn' && condition !== 'Damaged') return res.status(400).json({ error: 'condition must be Good, Worn, or Damaged' });
  const cleanNote = typeof note === 'string' && note.trim() ? note.trim() : null;
  if (cleanNote && cleanNote.length > 500) return res.status(400).json({ error: 'note must be 500 characters or less' });
  const pool = await getPool();
  // One conditional UPDATE replaces check-then-act: affectedRows counts changed
  // rows, so zero means unknown code or an exact no-op. Only that ambiguous
  // case needs a read to decide between 404 and a successful no-op response.
  const [r] = await pool.query(
    'UPDATE BookCopies SET `condition`=?, conditionNote=? WHERE copyCode=? AND (`condition` <> ? OR NOT (`conditionNote` <=> ?))',
    [condition, cleanNote, req.params.code, condition, cleanNote]
  );
  if (r.affectedRows === 0) {
    const [existing] = await pool.query('SELECT id FROM BookCopies WHERE copyCode=?', [req.params.code]);
    if (existing.length === 0) return res.status(404).json({ error: 'unknown copy code' });
  }
  res.json({ copyCode: req.params.code, condition, note: cleanNote });
});

module.exports = router;
