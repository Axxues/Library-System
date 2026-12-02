const router = require('express').Router();
const auth = require('../middleware/auth');
const { getPool } = require('../db');

const PROFILE_COLS = 'id, username, role, firstName, middleName, lastName, dob, email, phone, addrStreet, addrBarangay, addrCity, addrProvince, addrPostal, avatar, totpEnabled, accent';

router.get('/', auth, async (req, res) => {
  const pool = await getPool();
  const [rows] = await pool.query(`SELECT ${PROFILE_COLS} FROM Users WHERE id=?`, [req.user.id]);
  res.json(rows[0] || {});
});

router.put('/', auth, async (req, res) => {
  const b = req.body || {};
  if (!b.firstName || !b.lastName) return res.status(400).json({ error: 'first and last name required' });
  if (b.avatar && b.avatar.length > 50000) return res.status(400).json({ error: 'picture too large (50KB max)' });
  const pool = await getPool();
  await pool.query('UPDATE Users SET firstName=?, middleName=?, lastName=?, dob=?, email=?, phone=?, addrStreet=?, addrBarangay=?, addrCity=?, addrProvince=?, addrPostal=?, avatar=? WHERE id=?',
    [b.firstName, b.middleName || null, b.lastName, b.dob || null, b.email || null, b.phone || null, b.addrStreet || null, b.addrBarangay || null, b.addrCity || null, b.addrProvince || null, b.addrPostal || null, b.avatar || null, req.user.id]);
  res.json({ ok: true });
});

module.exports = router;
