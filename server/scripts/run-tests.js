'use strict';
/*
 * Test runner: rebuild a disposable MariaDB from db/schema.sql + db/seed.sql,
 * boot the API against it, then run the Node suite against that API.
 *
 * The live LibraryDB is never touched. Tests are live-API tests, so the server
 * itself must be pointed at the scratch database, not just the test process.
 */
const path = require('node:path');
const fs = require('node:fs/promises');
const { spawn } = require('node:child_process');
const dotenv = require('dotenv');

const ROOT = path.resolve(__dirname, '..');
dotenv.config({ path: path.join(ROOT, '.env') });

const TEST_DB = `${process.env.DB_NAME || 'LibraryDB'}_Test`;
const PORT = Number(process.env.TEST_PORT || 4011);
const BASE = `http://localhost:${PORT}`;

const dbConfig = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  multipleStatements: true,
};

async function prepareDatabase() {
  const mysql = require('mysql2/promise');
  const conn = await mysql.createConnection(dbConfig);
  try {
    await conn.query(`DROP DATABASE IF EXISTS \`${TEST_DB}\``);
    await conn.query(`CREATE DATABASE \`${TEST_DB}\` CHARACTER SET utf8mb4`);
    const rewrite = (sql) => sql
      .replace(/CREATE DATABASE IF NOT EXISTS LibraryDB[^;]*;/i,
        `CREATE DATABASE IF NOT EXISTS \`${TEST_DB}\` CHARACTER SET utf8mb4;`)
      .replace(/USE LibraryDB\s*;/gi, `USE \`${TEST_DB}\`;`);
    const schema = await fs.readFile(path.join(ROOT, 'db', 'schema.sql'), 'utf8');
    const seed = await fs.readFile(path.join(ROOT, 'db', 'seed.sql'), 'utf8');
    await conn.query(rewrite(schema));
    await conn.query(rewrite(seed));
    console.log(`test database rebuilt: ${TEST_DB}`);
  } finally {
    await conn.end();
  }
}

function startServer() {
  const env = { ...process.env, DB_NAME: TEST_DB, PORT: String(PORT) };
  const child = spawn(process.execPath, [path.join(ROOT, 'index.js')], {
    cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (d) => { log += d.toString(); });
  child.stderr.on('data', (d) => { log += d.toString(); });
  return { child, log: () => log };
}

async function waitReady(server) {
  for (let i = 0; i < 100; i++) {
    if (server.child.exitCode !== null) throw new Error('test server exited:\n' + server.log());
    try {
      const r = await fetch(BASE + '/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: 'staff1', password: 'staff123' }),
      });
      if (r.status === 200) return;
    } catch { /* not listening yet */ }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error('test server did not become ready:\n' + server.log());
}

function runTests() {
  const env = { ...process.env, TEST_BASE: BASE, DB_NAME: TEST_DB };
  const child = spawn(process.execPath, ['--test', '--test-concurrency=1'], {
    cwd: ROOT, env, stdio: 'inherit',
  });
  return new Promise((resolve) => child.on('exit', (code) => resolve(code ?? 1)));
}

async function main() {
  await prepareDatabase();
  const server = startServer();
  try {
    await waitReady(server);
    const code = await runTests();
    console.log(`\n${TEST_DB} left in place for inspection; it is rebuilt on every npm test.`);
    process.exitCode = code;
  } finally {
    if (server.child.exitCode === null) server.child.kill('SIGTERM');
  }
}

main().catch((e) => {
  console.error('test runner failed:', e);
  process.exitCode = 1;
});
