const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { authenticator } = require('otplib');
const { getPool } = require('../db');

router.post('/login', async (req, res) => {
  const pool = await getPool();
  const [rows] = await pool.query('SELECT * FROM Users WHERE username=?', [req.body.username]);
  const u = rows[0];
  if (!u || !(await bcrypt.compare(req.body.password || '', u.hash))) return res.status(401).json({ error: 'bad credentials' });
  if (u.totpEnabled) return res.json({ totpRequired: true, userId: u.id });
  res.json({ token: jwt.sign({ id: u.id, role: u.role }, process.env.JWT_SECRET, { expiresIn: '8h' }), role: u.role });
});

router.post('/totp', async (req, res) => {
  const { userId, code } = req.body || {};
  const pool = await getPool();
  const [rows] = await pool.query('SELECT * FROM Users WHERE id=?', [userId]);
  const u = rows[0];
  if (!u || !u.totpEnabled || !authenticator.check(code || '', u.totpSecret || '')) return res.status(401).json({ error: 'bad code' });
  res.json({ token: jwt.sign({ id: u.id, role: u.role }, process.env.JWT_SECRET, { expiresIn: '8h' }), role: u.role });
});

module.exports = router;
