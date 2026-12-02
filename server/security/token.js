const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');

// The JWT carries a fingerprint of the current password hash instead of a
// schema column. Changing the password changes the hash, so every token issued
// before the change stops matching at the next request.
function fingerprint(hash) {
  return crypto.createHash('sha256').update(String(hash || '')).digest('hex').slice(0, 16);
}

function signToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role, pv: fingerprint(user.hash) },
    process.env.JWT_SECRET,
    { expiresIn: '8h' }
  );
}

module.exports = { fingerprint, signToken };
