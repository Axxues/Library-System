const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const mysql = require('mysql2/promise');

let pool;

// Managed MySQL (TiDB Cloud, Aiven, PlanetScale, RDS) refuses plaintext
// connections, so TLS is opt-in through the environment. DB_SSL accepts:
//   off      - never use TLS (local XAMPP/MariaDB, the default)
//   required - TLS, certificate not verified (traffic is still encrypted)
//   verify   - TLS with the server certificate verified against DB_SSL_CA,
//              or the system trust store when no CA is supplied
function sslConfig(env = process.env) {
  const mode = String(env.DB_SSL || 'off').trim().toLowerCase();
  if (mode === 'off' || mode === '' || mode === 'false' || mode === '0') return undefined;

  const ca = env.DB_SSL_CA
    ? String(env.DB_SSL_CA).replace(/\\n/g, '\n')
    : undefined;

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

function getPool() {
  if (pool) return pool;
  pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    charset: 'utf8mb4',
    namedPlaceholders: false,
    ssl: sslConfig(),
    waitForConnections: true,
    connectionLimit: poolSize(),
    // Bounded queue: extra requests fail fast instead of piling up behind a
    // long lock and stalling unrelated reads indefinitely.
    queueLimit: 100,
    connectTimeout: 10000,
    enableKeepAlive: true,
  });
  return pool;
}

async function getTransaction(pool = getPool()) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
  } catch (e) {
    // A failed BEGIN leaves the connection checked out; release it before the
    // error propagates so a broken transaction cannot leak pool capacity.
    conn.release();
    throw e;
  }
  return {
    conn,
    commit: () => conn.commit(),
    rollback: () => conn.rollback(),
    release: () => conn.release(),
  };
}

module.exports = { getPool, getTransaction, sslConfig, poolSize };
