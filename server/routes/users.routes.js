const router = require('express').Router();
const bcrypt = require('bcryptjs');
const auth = require('../middleware/auth');
const { requireRole } = require('../middleware/auth');
const { getPool } = require('../db');
const { isPoolBusy } = require('../errors');

// Account management is admin-only. Admins can see every account, create staff accounts, edit a
// person's details, reset another account's password and disable/enable accounts. Nothing here ever
// returns a password hash or a 2FA secret, and no request can change a username or a role.
router.use(auth, requireRole('admin'));

const DETAIL_COLS = 'id, username, role, active, firstName, middleName, lastName, DATE_FORMAT(dob, \'%Y-%m-%d\') AS dob, email, phone, addrStreet, addrBarangay, addrCity, addrProvince, addrPostal, avatar';

const fail = (res, e, message) => {
  if (isPoolBusy(e)) return res.status(503).json({ error: 'server busy, try again' });
  return res.status(500).json({ error: message });
};
const validId = (v) => /^\d{1,10}$/.test(String(v));

router.get('/', async (req, res) => {
  try {
    const pool = await getPool();
    const [rows] = await pool.query('SELECT id, username, role, active, firstName, lastName, email, avatar FROM Users ORDER BY role, username');
    res.json(rows);
  } catch (e) {
    fail(res, e, 'could not load accounts');
  }
});

router.post('/', async (req, res) => {
  const { username, password } = req.body || {};
  const name = typeof username === 'string' ? username.trim() : '';
  if (!/^[A-Za-z0-9._-]{3,50}$/.test(name)) {
    return res.status(400).json({ error: 'username must be 3-50 letters, numbers, dots, dashes or underscores' });
  }
  if (typeof password !== 'string' || password.length < 6 || password.length > 72) {
    return res.status(400).json({ error: 'password must be 6-72 characters' });
  }
  try {
    const pool = await getPool();
    const hash = await bcrypt.hash(password, 10);
    const [r] = await pool.query("INSERT INTO Users (username, hash, role) VALUES (?, ?, 'staff')", [name, hash]);
    res.json({ id: r.insertId, username: name, role: 'staff' });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY' || e.errno === 1062) return res.status(409).json({ error: 'username already taken' });
    fail(res, e, 'could not create account');
  }
});

router.get('/:id', async (req, res) => {
  if (!validId(req.params.id)) return res.status(404).json({ error: 'unknown account' });
  try {
    const pool = await getPool();
    const [rows] = await pool.query(`SELECT ${DETAIL_COLS} FROM Users WHERE id=?`, [req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'unknown account' });
    res.json(rows[0]);
  } catch (e) {
    fail(res, e, 'could not load account');
  }
});

router.put('/:id', async (req, res) => {
  const b = req.body || {};
  if (!String(b.firstName || '').trim() || !String(b.lastName || '').trim()) {
    return res.status(400).json({ error: 'first and last name required' });
  }
  if (b.avatar && String(b.avatar).length > 50000) return res.status(400).json({ error: 'picture too large (50KB max)' });
  if (!validId(req.params.id)) return res.status(404).json({ error: 'unknown account' });
  const text = (v) => String(v || '').trim() || null;
  try {
    const pool = await getPool();
    const [r] = await pool.query(
      'UPDATE Users SET firstName=?, middleName=?, lastName=?, dob=?, email=?, phone=?, addrStreet=?, addrBarangay=?, addrCity=?, addrProvince=?, addrPostal=?, avatar=? WHERE id=?',
      [text(b.firstName), text(b.middleName), text(b.lastName), b.dob || null, text(b.email), text(b.phone), text(b.addrStreet), text(b.addrBarangay), text(b.addrCity), text(b.addrProvince), text(b.addrPostal), b.avatar || null, req.params.id]
    );
    if (!r.affectedRows) {
      const [exists] = await pool.query('SELECT id FROM Users WHERE id=?', [req.params.id]);
      if (!exists[0]) return res.status(404).json({ error: 'unknown account' });
    }
    const [rows] = await pool.query(`SELECT ${DETAIL_COLS} FROM Users WHERE id=?`, [req.params.id]);
    res.json(rows[0]);
  } catch (e) {
    fail(res, e, 'could not update account');
  }
});

// Disable/enable an account. Nothing is deleted. A disabled account cannot sign in and its open
// sessions stop working at once (see middleware/auth.js).
router.patch('/:id/active', async (req, res) => {
  const { active } = req.body || {};
  if (typeof active !== 'boolean') return res.status(400).json({ error: 'active must be true or false' });
  if (!validId(req.params.id)) return res.status(404).json({ error: 'unknown account' });
  if (!active && Number(req.params.id) === Number(req.user.id)) {
    return res.status(400).json({ error: 'you cannot disable your own account' });
  }
  try {
    const pool = await getPool();
    const [exists] = await pool.query('SELECT id FROM Users WHERE id=?', [req.params.id]);
    if (!exists[0]) return res.status(404).json({ error: 'unknown account' });
    await pool.query('UPDATE Users SET active=? WHERE id=?', [active ? 1 : 0, req.params.id]);
    const [rows] = await pool.query(`SELECT ${DETAIL_COLS} FROM Users WHERE id=?`, [req.params.id]);
    res.json(rows[0]);
  } catch (e) {
    fail(res, e, 'could not update account');
  }
});

// Reset another account's password. The admin supplies only the new value: the
// old password is not required and nothing is echoed back.
//
// This signs that person out everywhere. Tokens carry a fingerprint of the
// password hash (security/token.js), so changing the hash stops every token
// issued before the change from matching.
//
// Changing your own password goes through /api/settings/password instead, which
// requires the current password — an admin should not be able to rotate their own
// credentials from a screen that does not ask for them.
router.patch('/:id/password', async (req, res) => {
  const { password } = req.body || {};
  if (typeof password !== 'string' || password.length < 6 || password.length > 72) {
    return res.status(400).json({ error: 'password must be 6-72 characters' });
  }
  if (!validId(req.params.id)) return res.status(404).json({ error: 'unknown account' });
  if (Number(req.params.id) === Number(req.user.id)) {
    return res.status(400).json({ error: 'change your own password from your profile page' });
  }
  try {
    const pool = await getPool();
    const [exists] = await pool.query('SELECT id FROM Users WHERE id=?', [req.params.id]);
    if (!exists[0]) return res.status(404).json({ error: 'unknown account' });
    const hash = await bcrypt.hash(password, 10);
    await pool.query('UPDATE Users SET hash=? WHERE id=?', [hash, req.params.id]);
    res.json({ ok: true });
  } catch (e) {
    fail(res, e, 'could not change password');
  }
});

module.exports = router;
