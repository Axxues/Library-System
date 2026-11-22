require('dotenv').config();
const mysql = require('mysql2/promise');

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
    waitForConnections: true,
    connectionLimit: 10,
  });
  return pool;
}

async function getTransaction() {
  const conn = await (await getPool()).getConnection();
  await conn.beginTransaction();
  return {
    conn,
    commit: () => conn.commit(),
    rollback: () => conn.rollback(),
    release: () => conn.release(),
  };
}

module.exports = { getPool, getTransaction };
