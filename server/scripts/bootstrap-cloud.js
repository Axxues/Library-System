// server/scripts/bootstrap-cloud.js — apply db/schema.sql (and optionally db/seed.sql)
// to a managed MySQL-compatible database.
//
// The LAN installer runs the .sql files by hand against XAMPP, where `CREATE
// DATABASE LibraryDB; USE LibraryDB;` is meaningful. On a managed instance the
// database already exists and the account usually cannot create one, so those
// two statements are dropped here and the rest is applied to DB_NAME.
//
//   node scripts/bootstrap-cloud.js            # tables only
//   node scripts/bootstrap-cloud.js --seed     # tables + demo rows
//   node scripts/bootstrap-cloud.js --dry-run  # print what would run
//
// Safe to re-run: the schema uses CREATE TABLE IF NOT EXISTS and the seed uses
// ON DUPLICATE KEY / INSERT IGNORE.
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const mysql = require('mysql2/promise');
// Deliberately not require('../db'): that module loads server/.env at require
// time, and a local development file must not decide which account a migration
// connects as. Here the process environment is the only source of truth.
const { sslConfig, poolSize } = require('../db-config');

const DB_DIR = path.join(__dirname, '..', 'db');
const SCHEMA = path.join(DB_DIR, 'schema.sql');
const SEED = path.join(DB_DIR, 'seed.sql');

// Turn a .sql file into executable statements. Line comments are dropped and
// statements are split on `;`. Sufficient for these files: neither contains a
// stored routine, a delimiter change, or a `;` inside a string literal.
function statementsFrom(sql) {
  const kept = sql
    .split(/\r?\n/)
    .filter((line) => !line.trimStart().startsWith('--'))
    .join('\n');
  return kept
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
}

// `CREATE DATABASE` / `USE` are the two statements that cannot run on a managed
// instance: the database is chosen by the connection and may not be creatable.
function isLocalOnly(stmt) {
  return /^CREATE\s+DATABASE\b/i.test(stmt) || /^USE\b/i.test(stmt);
}

// Bootstrap needs DDL rights, which the runtime account deliberately does not
// have (it is limited to SELECT/INSERT/UPDATE). Fall back to DB_ADMIN_USER the
// same way the other maintenance scripts do.
function connectionOptions(env = process.env, database = env.DB_NAME) {
  return {
    host: env.DB_HOST,
    port: env.DB_PORT ? Number(env.DB_PORT) : 3306,
    user: env.DB_ADMIN_USER ?? env.DB_USER,
    password: env.DB_ADMIN_PASSWORD ?? env.DB_PASSWORD,
    database,
    charset: 'utf8mb4',
    ssl: sslConfig(env),
    connectTimeout: 15000,
    multipleStatements: false,
  };
}

// A brand-new instance may not have the database yet. Connecting without one
// and creating it is friendlier than "Unknown database".
async function ensureDatabase(env = process.env) {
  const name = env.DB_NAME;
  if (!name) throw new Error('DB_NAME is not set');
  // Hyphens are legal in a MySQL database name and common in cloud console
  // defaults, and backticks make them safe to interpolate. Backticks and
  // whitespace are what would actually break the quoting, so only those (and
  // other shell/SQL punctuation) are rejected.
  if (!/^[A-Za-z0-9_-]+$/.test(name)) {
    throw new Error(`DB_NAME "${name}" may only contain letters, digits, underscore or hyphen`);
  }
  let conn;
  try {
    conn = await mysql.createConnection(connectionOptions(env, name));
    return { created: false, conn };
  } catch (e) {
    if (e.code !== 'ER_BAD_DB_ERROR') throw e;
  }
  // null, not undefined: a default parameter fires on undefined, which would
  // put DB_NAME straight back into the handshake and fail with the same
  // "Unknown database" we are here to recover from.
  const admin = await mysql.createConnection(connectionOptions(env, null));
  try {
    await admin.query(`CREATE DATABASE IF NOT EXISTS \`${name}\` CHARACTER SET utf8mb4`);
    console.log(`created database ${name}`);
  } finally {
    await admin.end();
  }
  conn = await mysql.createConnection(connectionOptions(env, name));
  return { created: true, conn };
}

async function apply(conn, file, { dryRun = false } = {}) {
  const statements = statementsFrom(fs.readFileSync(file, 'utf8')).filter((s) => !isLocalOnly(s));
  let applied = 0;
  for (const stmt of statements) {
    if (dryRun) {
      console.log(`-- ${stmt.replace(/\s+/g, ' ').slice(0, 100)}`);
      continue;
    }
    await conn.query(stmt);
    applied += 1;
  }
  console.log(`${path.basename(file)}: ${dryRun ? statements.length + ' statements (dry run)' : applied + ' statements applied'}`);
  return statements.length;
}

async function main(argv = process.argv.slice(2)) {
  const seed = argv.includes('--seed');
  const dryRun = argv.includes('--dry-run');
  const env = process.env;
  console.log(`target ${env.DB_ADMIN_USER ?? env.DB_USER}@${env.DB_HOST}:${env.DB_PORT || 3306}/${env.DB_NAME} (ssl: ${env.DB_SSL || 'off'}, pool ${poolSize(env)})`);

  // A dry run is for inspecting the SQL, so it must not need a reachable server.
  if (dryRun) {
    await apply(null, SCHEMA, { dryRun });
    if (seed) await apply(null, SEED, { dryRun });
    return;
  }

  const { conn } = await ensureDatabase(env);
  try {
    await apply(conn, SCHEMA, { dryRun });
    if (seed) await apply(conn, SEED, { dryRun });
    const [tables] = await conn.query(
      'SELECT TABLE_NAME AS t FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME'
    );
    console.log(`tables: ${tables.map((r) => r.t).join(', ') || '(none)'}`);
    const [counts] = await conn.query('SELECT (SELECT COUNT(*) FROM Books) AS books, (SELECT COUNT(*) FROM Users) AS users, (SELECT COUNT(*) FROM Loans) AS loans');
    console.log(`rows: ${counts[0].books} books, ${counts[0].users} users, ${counts[0].loans} loans`);
  } finally {
    await conn.end();
  }
}

module.exports = { statementsFrom, isLocalOnly, connectionOptions, ensureDatabase, apply };

if (require.main === module) {
  main().catch((e) => {
    console.error('bootstrap failed:', e.code ? `${e.code}: ${e.message}` : e);
    process.exitCode = 1;
  });
}
