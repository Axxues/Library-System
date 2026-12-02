'use strict';
/*
 * Test runner: run the live-API suite against the real LibraryDB on XAMPP MySQL.
 *
 * The tests are integration tests — they exercise the actual API and the actual
 * database. Because they create books/patrons/loans, we snapshot every mutable
 * table first and restore it afterwards, so a run leaves no fixtures behind.
 *
 * The suite always gets its own API process on TEST_PORT rather than borrowing
 * the one on :4000. Sharing the production instance had two consequences: the
 * suite's own logins tripped the per-IP login limiter (sporadic 401s at random
 * points in a run) and the test loans could trigger a background retrain that
 * overwrote the artifact mid-run, so ML parity assertions drifted. Set TEST_BASE
 * to attach to an API someone else is running instead.
 */
const path = require('node:path');
const { spawn } = require('node:child_process');
const dotenv = require('dotenv');

const ROOT = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(ROOT, '.env') });
// Integration tests accumulate loans; never let that start the Python trainer.
process.env.ML_AUTO_TRAIN = '0';

const DB_NAME = process.env.DB_NAME || 'LibraryDB';
const ATTACH = Boolean(process.env.TEST_BASE);
const PORT = Number(process.env.TEST_PORT || 4011);
const BASE = process.env.TEST_BASE || `http://localhost:${PORT}`;
const TABLES = ['Users', 'Patrons', 'Books', 'BookCopies', 'Loans', 'Logs'];
const backupName = (t) => `__test_backup_${t}`;

const mysql = require('mysql2/promise');
const { adminConfig } = require('./db-admin');
// The API and the tests run with admin credentials against the (test) database; the limited
// DB_USER only has rights on the production database.
const childEnv = {
  ...process.env,
  DB_USER: adminConfig().user,
  DB_PASSWORD: adminConfig().password,
  PORT: String(PORT),
  // The suite drives far more logins per minute than a human ever would.
  LOGIN_RATE_MAX: '10000',
};
const dbConfig = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  ...adminConfig(),
  database: DB_NAME,
  multipleStatements: true,
};

async function snapshot(conn) {
  for (const t of TABLES) {
    await conn.query(`DROP TABLE IF EXISTS \`${backupName(t)}\``);
    await conn.query(`CREATE TABLE \`${backupName(t)}\` LIKE \`${t}\``);
    await conn.query(`INSERT INTO \`${backupName(t)}\` SELECT * FROM \`${t}\``);
  }
  const [rows] = await conn.query(
    'SELECT LOWER(table_name) AS name, auto_increment FROM information_schema.tables WHERE table_schema=?',
    [DB_NAME]
  );
  const auto = {};
  for (const r of rows) auto[r.name] = r.auto_increment || 1;
  return auto;
}

async function restore(conn, auto) {
  await conn.query('SET FOREIGN_KEY_CHECKS=0');
  try {
    for (const t of TABLES) {
      await conn.query(`DELETE FROM \`${t}\``);
      await conn.query(`INSERT INTO \`${t}\` SELECT * FROM \`${backupName(t)}\``);
      await conn.query(`ALTER TABLE \`${t}\` AUTO_INCREMENT=${auto[t.toLowerCase()] || 1}`);
    }
  } finally {
    for (const t of TABLES) {
      await conn.query(`DROP TABLE IF EXISTS \`${backupName(t)}\``);
    }
    await conn.query('SET FOREIGN_KEY_CHECKS=1');
  }
}

async function apiUp(base = BASE) {
  try {
    const r = await fetch(base + '/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'staff1', password: 'staff123' }),
    });
    return r.status === 200;
  } catch { return false; }
}

function startServer() {
  const child = spawn(process.execPath, [path.join(ROOT, 'index.js')], {
    cwd: ROOT, env: childEnv, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (d) => { log += d.toString(); });
  child.stderr.on('data', (d) => { log += d.toString(); });
  return { child, log: () => log };
}

async function waitReady(server) {
  for (let i = 0; i < 100; i++) {
    if (server.child.exitCode !== null) throw new Error('API exited:\n' + server.log());
    if (await apiUp()) return;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error('API did not become ready:\n' + server.log());
}

function runTests() {
  const child = spawn(process.execPath, ['--test', '--test-concurrency=1'], {
    cwd: ROOT, env: { ...childEnv, TEST_BASE: BASE }, stdio: 'inherit',
  });
  return new Promise((resolve) => child.on('exit', (code) => resolve(code ?? 1)));
}

async function main() {
  const conn = await mysql.createConnection(dbConfig);
  const auto = await snapshot(conn);
  console.log(`snapshot taken: ${DB_NAME} on ${dbConfig.host}:${dbConfig.port} (real MySQL)`);

  let server = null;
  try {
    if (ATTACH) {
      if (!(await apiUp())) throw new Error(`no API answering at ${BASE}`);
      console.log(`attached to the API already running at ${BASE}`);
    } else {
      if (await apiUp()) throw new Error(`port ${PORT} is already in use; stop that server or set TEST_PORT`);
      server = startServer();
      await waitReady(server);
      console.log(`started a test API at ${BASE} against ${DB_NAME}`);
    }
    process.exitCode = await runTests();
  } finally {
    if (server && server.child.exitCode === null) server.child.kill('SIGTERM');
    await restore(conn, auto);
    await conn.end();
    console.log(`${DB_NAME} restored to its pre-test state`);
  }
}

main().catch((e) => {
  console.error('test runner failed:', e);
  process.exitCode = 1;
});
