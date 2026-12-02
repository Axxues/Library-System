const jwt = require('jsonwebtoken');
const { getPool } = require('../db');
const { fingerprint } = require('../security/token');

// Verifies the JWT and then checks it against the live password hash. The
// second step is what makes a password change revoke every older token.
async function auth(req, res, next) {
  try {
    const payload = jwt.verify(
      (req.headers.authorization || '').replace('Bearer ', ''),
      process.env.JWT_SECRET
    );
    const pool = await getPool();
    const [rows] = await pool.query('SELECT role, hash FROM Users WHERE id=?', [payload.id]);
    const user = rows[0];
    if (!user || payload.pv !== fingerprint(user.hash)) {
      return res.status(401).json({ error: 'login required' });
    }
    // The database is authoritative for the role, so demoting an admin takes
    // effect immediately instead of at token expiry.
    req.user = { ...payload, role: user.role };
    next();
  } catch {
    return res.status(401).json({ error: 'login required' });
  }
}

// Role gate for management endpoints. Circulation and reads stay available to
// every authenticated staff member; catalog/patron/condition writes are admin.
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
