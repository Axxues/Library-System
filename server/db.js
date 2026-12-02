const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const mysql = require('mysql2/promise');
// The pure helpers live in db-config.js so tools that must NOT see this local
// .env can import them without triggering dotenv above.
const { sslConfig, poolSize } = require('./db-config');

let pool;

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
