const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { authenticator } = require('otplib');
const { getPool } = require('../db');
const { signToken } = require('../security/token');
const { createRateLimiter, createFailureThrottle } = require('../middleware/rate-limit');

// The integration suite signs in from one address far more often than a person
// ever would, so the ceiling is configurable. The failure throttle below stays
// fixed: it counts only wrong passwords, keyed by IP + username, and the suite
// asserts that behaviour.
const LOGIN_RATE_MAX = Number(process.env.LOGIN_RATE_MAX) || 60;
const loginLimiter = createRateLimiter({ windowMs: 60_000, max: LOGIN_RATE_MAX, message: 'too many login requests' });
const loginFailures = createFailureThrottle({ windowMs: 15 * 60_000, max: 8 });
const totpLimiter = createRateLimiter({ windowMs: 60_000, max: 20, message: 'too many verification attempts' });

router.post('/login', loginLimiter, async (req, res) => {
  const { username, password } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) return res.status(400).json({ error: 'username and password required' });
  if (loginFailures.blocked(req)) {
    res.set('Retry-After', '900');
    return res.status(429).json({ error: 'too many failed attempts, try again later' });
  }
  const pool = await getPool();
  const [rows] = await pool.query('SELECT * FROM Users WHERE username=?', [username]);
  const u = rows[0];
  if (!u || !(await bcrypt.compare(password, u.hash))) {
    loginFailures.fail(req);
    return res.status(401).json({ error: 'bad credentials' });
  }
  loginFailures.succeed(req);
  if (Number(u.active) === 0) return res.status(403).json({ error: 'account disabled' });
  if (u.totpEnabled) return res.json({ totpRequired: true, userId: u.id });
  res.json({ token: signToken(u), role: u.role });
});

router.post('/totp', totpLimiter, async (req, res) => {
  const { userId, code } = req.body || {};
  const pool = await getPool();
  const [rows] = await pool.query('SELECT * FROM Users WHERE id=?', [userId]);
  const u = rows[0];
  if (!u || !u.totpEnabled || !authenticator.check(String(code || ''), u.totpSecret || '')) {
    return res.status(401).json({ error: 'bad code' });
  }
  if (Number(u.active) === 0) return res.status(403).json({ error: 'account disabled' });
  res.json({ token: signToken(u), role: u.role });
});

module.exports = router;
