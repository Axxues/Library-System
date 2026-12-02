// Pure configuration helpers, deliberately free of any I/O.
//
// These live apart from db.js because db.js loads server/.env at require time.
// A migration script pointed at a managed database must not pick up the local
// development .env — doing so silently overrode the operator's DB_USER with the
// library PC's DB_ADMIN_USER=root, which TiDB rejects for lacking its
// <prefix>. A tool that connects to production should see only the environment
// it was handed.

// Managed MySQL (TiDB Cloud, Aiven, RDS) refuses plaintext connections, so TLS
// is opt-in through the environment. DB_SSL accepts:
//   off      - never use TLS (local XAMPP/MariaDB, the default)
//   required - TLS, certificate not verified (traffic is still encrypted)
//   verify   - TLS with the server certificate verified against DB_SSL_CA,
//              or the system trust store when no CA is supplied
function sslConfig(env = process.env) {
  const mode = String(env.DB_SSL || 'off').trim().toLowerCase();
  if (mode === 'off' || mode === '' || mode === 'false' || mode === '0') return undefined;

  const ca = env.DB_SSL_CA ? String(env.DB_SSL_CA).replace(/\\n/g, '\n') : undefined;

  if (mode === 'required' || mode === 'true' || mode === '1') {
    // Encrypt, but do not fail on an unknown CA. Managed providers rotate
    // roots and a hard failure here takes the whole site down.
    return { minVersion: 'TLSv1.2', rejectUnauthorized: false, ...(ca ? { ca } : {}) };
  }
  if (mode === 'verify') {
    return { minVersion: 'TLSv1.2', rejectUnauthorized: true, ...(ca ? { ca } : {}) };
  }
  throw new Error(`DB_SSL must be off, required or verify (got "${mode}")`);
}

// A LAN MariaDB handles 25 comfortably, so that stays the default. Managed
// free tiers cap concurrent connections far lower, so the cloud deployment
// sets DB_POOL_SIZE explicitly instead of this default being lowered.
function poolSize(env = process.env) {
  const n = Number(env.DB_POOL_SIZE);
  if (!Number.isFinite(n) || n <= 0) return 25;
  return Math.min(Math.max(Math.trunc(n), 1), 50);
}

module.exports = { sslConfig, poolSize };
