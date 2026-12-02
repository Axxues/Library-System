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

// "Deleting" a copy archives it: it leaves the catalog and can no longer be borrowed, but its loan history stays.
router.post('/:code/archive', auth, requireRole('admin'), async (req, res) => {
  const pool = await getPool();
  const [r] = await pool.query(
    "UPDATE BookCopies SET archivedAt=NOW() WHERE copyCode=? AND archivedAt IS NULL AND status='Available' AND NOT EXISTS (SELECT 1 FROM Loans l WHERE l.copyId=BookCopies.id AND l.returnAt IS NULL)",
    [req.params.code]
  );
  if (r.affectedRows === 0) {
    const [rows] = await pool.query('SELECT status, archivedAt FROM BookCopies WHERE copyCode=?', [req.params.code]);
    if (!rows[0] || rows[0].archivedAt) return res.status(404).json({ error: 'unknown copy code' });
    return res.status(409).json({ error: 'This copy is on loan. Check it in before archiving.' });
  }
  res.json({ copyCode: req.params.code, archived: true });
});

router.post('/:code/unarchive', auth, requireRole('admin'), async (req, res) => {
  const pool = await getPool();
  const [r] = await pool.query('UPDATE BookCopies SET archivedAt=NULL WHERE copyCode=? AND archivedAt IS NOT NULL', [req.params.code]);
  if (r.affectedRows === 0) return res.status(404).json({ error: 'unknown or not archived' });
  res.json({ copyCode: req.params.code, archived: false });
});

module.exports = router;
