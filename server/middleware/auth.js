const jwt = require('jsonwebtoken');
const { getPool } = require('../db');
const { fingerprint } = require('../security/token');
const { isPoolBusy } = require('../errors');

// Verifies the JWT and then checks it against the live password hash. The
// second step is what makes a password change revoke every older token.
async function auth(req, res, next) {
  let payload;
  try {
    payload = jwt.verify(
      (req.headers.authorization || '').replace('Bearer ', ''),
      process.env.JWT_SECRET
    );
  } catch {
    return res.status(401).json({ error: 'login required' });
  }
  try {
    const pool = await getPool();
    const [rows] = await pool.query('SELECT role, hash, active FROM Users WHERE id=?', [payload.id]);
    const user = rows[0];
    // A disabled account's open sessions stop working immediately.
    if (!user || Number(user.active) === 0 || payload.pv !== fingerprint(user.hash)) {
      return res.status(401).json({ error: 'login required' });
    }
    // The database is authoritative for the role, so demoting an admin takes
    // effect immediately instead of at token expiry.
    req.user = { ...payload, role: user.role };
  } catch (e) {
    // A full pool queue or a DB outage is not a bad login: answering 401 would
    // make the client discard a valid token and sign the staff member out.
    if (isPoolBusy(e)) return res.status(503).json({ error: 'server busy, try again' });
    console.error('auth check failed:', e);
    return res.status(500).json({ error: 'request failed' });
  }
  next();
}

// Role gate for management endpoints. Circulation, reads, patron registration and adding
// books are open to every authenticated staff member (decision recorded 2026-12-02);
// copy-condition changes and other management writes are admin-only.
function requireRole(...roles) {
  return function roleGuard(req, res, next) {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'admin required' });
    }
    next();
  };
}

module.exports = auth;
module.exports.requireRole = requireRole;
