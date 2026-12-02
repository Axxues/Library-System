const router = require('express').Router();
const bcrypt = require('bcryptjs');
const QRCode = require('qrcode');
const { authenticator } = require('otplib');
const auth = require('../middleware/auth');
const { getPool } = require('../db');
const { signToken } = require('../security/token');

router.post('/password', auth, async (req, res) => {
  const { current, next } = req.body || {};
  if (!next || next.length < 6) return res.status(400).json({ error: 'new password min 6 chars' });
  const pool = await getPool();
  const [rows] = await pool.query('SELECT hash FROM Users WHERE id=?', [req.user.id]);
  const u = rows[0];
  if (!u || !(await bcrypt.compare(current || '', u.hash))) return res.status(400).json({ error: 'current password wrong' });
  const hash = await bcrypt.hash(next, 10);
  await pool.query('UPDATE Users SET hash=? WHERE id=?', [hash, req.user.id]);
  // The hash is part of every token's fingerprint, so the caller must swap its
  // old token for one issued against the new hash.
  const [fresh] = await pool.query('SELECT id, role, hash FROM Users WHERE id=?', [req.user.id]);
  res.json({ ok: true, token: signToken(fresh[0]), role: fresh[0].role });
});

router.post('/accent', auth, async (req, res) => {
  const { accent } = req.body || {};
  if (accent !== null && accent !== undefined && !/^#[0-9a-fA-F]{6}$/.test(accent)) return res.status(400).json({ error: 'accent must be #rrggbb' });
  const pool = await getPool();
  await pool.query('UPDATE Users SET accent=? WHERE id=?', [accent || null, req.user.id]);
  res.json({ ok: true });
});

router.post('/totp/setup', auth, async (req, res) => {
  const secret = authenticator.generateSecret();
  const pool = await getPool();
  const [rows] = await pool.query('SELECT username FROM Users WHERE id=?', [req.user.id]);
  const u = rows[0];
  await pool.query('UPDATE Users SET totpSecret=? WHERE id=?', [secret, req.user.id]);
  const otpauth_url = authenticator.keyuri(u.username, 'StoTomasLibrary', secret);
  res.json({ secret, otpauth_url, qr: await QRCode.toDataURL(otpauth_url) });
});

router.post('/totp/verify', auth, async (req, res) => {
  const pool = await getPool();
  const [rows] = await pool.query('SELECT totpSecret FROM Users WHERE id=?', [req.user.id]);
  const u = rows[0];
  if (!u || !u.totpSecret || !authenticator.check(String((req.body || {}).code || ''), u.totpSecret)) return res.status(400).json({ error: 'bad code' });
  await pool.query('UPDATE Users SET totpEnabled=1 WHERE id=?', [req.user.id]);
  res.json({ ok: true });
});

router.post('/totp/disable', auth, async (req, res) => {
  const pool = await getPool();
  const [rows] = await pool.query('SELECT hash FROM Users WHERE id=?', [req.user.id]);
  const u = rows[0];
  if (!u || !(await bcrypt.compare((req.body || {}).password || '', u.hash))) return res.status(400).json({ error: 'password wrong' });
  await pool.query('UPDATE Users SET totpEnabled=0, totpSecret=NULL WHERE id=?', [req.user.id]);
  res.json({ ok: true });
});

module.exports = router;
