'use strict';
/*
 * Database backup. Usage:
 *   node scripts/backup.js                 dump LibraryDB to BACKUP_DIR and prune old dumps
 *   node scripts/backup.js --verify        also restore the new dump into a scratch database,
 *                                          compare row counts with the live data, then drop it
 *   node scripts/backup.js --keep 30       keep the newest 30 dumps (default 14)
 * Settings (server/.env): BACKUP_DIR (default <repo>/backups), MYSQLDUMP / MYSQL (binary paths),
 * and DB_ADMIN_USER / DB_ADMIN_PASSWORD for the dump. Copy BACKUP_DIR off this machine regularly.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const PREFIX = 'LibraryDB-';
const TABLES = ['Users', 'Patrons', 'Books', 'BookCopies', 'Loans', 'Logs'];

const pad = (n) => String(n).padStart(2, '0');

function backupFileName(d = new Date()) {
  return `${PREFIX}${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.sql`;
}

function filesToPrune(files, keep) {
  const mine = files.filter((f) => /^LibraryDB-\d{8}-\d{6}\.sql$/.test(f)).sort();
  return mine.slice(0, Math.max(0, mine.length - keep));
}

function dumpLooksComplete(text) {
  return /-- Dump completed on /.test(text.slice(-300));
}

function compareCounts(live, restored) {
  return Object.keys(live).flatMap((t) => (
    live[t] === restored[t] ? [] : [`${t}: live ${live[t]} vs restored ${restored[t] === undefined ? 'missing' : restored[t]}`]
  ));
}

function findBinary(envName, xamppName, fallback) {
  if (process.env[envName]) return process.env[envName];
  const x = path.join('C:\\xampp\\mysql\\bin', xamppName);
  return fs.existsSync(x) ? x : fallback;
}

function run(bin, args, { env, stdin, stdout } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { env, windowsHide: true, stdio: [stdin ? 'pipe' : 'ignore', stdout ? 'pipe' : 'ignore', 'pipe'] });
    let err = '';
    child.stderr.on('data', (d) => { err += d; });
    if (stdin) fs.createReadStream(stdin).pipe(child.stdin);
    if (stdout) child.stdout.pipe(fs.createWriteStream(stdout));
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${path.basename(bin)} exited ${code}: ${err.trim().slice(-400)}`))));
  });
}

async function main() {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
  const mysql = require('mysql2/promise');
  const { adminConfig } = require('./db-admin');
  const cfg = adminConfig();
  const dir = process.env.BACKUP_DIR || path.join(__dirname, '..', '..', 'backups');
  const keepArg = process.argv.indexOf('--keep');
  const keep = keepArg > -1 ? Number(process.argv[keepArg + 1]) : 14;
  const env = { ...process.env, ...(cfg.password ? { MYSQL_PWD: cfg.password } : {}) };
  const conn = ['-h', cfg.host, '-P', String(cfg.port), '-u', cfg.user];

  fs.mkdirSync(dir, { recursive: true });
  const name = backupFileName();
  const final = path.join(dir, name);
  const tmp = final + '.partial';
  await run(findBinary('MYSQLDUMP', 'mysqldump.exe', 'mysqldump'),
    [...conn, '--single-transaction', '--routines', '--default-character-set=utf8mb4', '--result-file=' + tmp, 'LibraryDB'], { env });
  const size = fs.statSync(tmp).size;
  if (!dumpLooksComplete(fs.readFileSync(tmp, 'utf8').slice(-300))) throw new Error('dump is incomplete (no trailer): ' + tmp);
  fs.renameSync(tmp, final);
  console.log(`backup written: ${final} (${size} bytes)`);

  for (const f of filesToPrune(fs.readdirSync(dir), keep)) { fs.unlinkSync(path.join(dir, f)); console.log('pruned', f); }

  if (process.argv.includes('--verify')) {
    const scratch = 'LibraryDB_restore_check';
    const admin = await mysql.createConnection(cfg);
    try {
      await admin.query(`DROP DATABASE IF EXISTS \`${scratch}\``);
      await admin.query(`CREATE DATABASE \`${scratch}\` CHARACTER SET utf8mb4`);
      await run(findBinary('MYSQL', 'mysql.exe', 'mysql'), [...conn, '--default-character-set=utf8mb4', scratch], { env, stdin: final });
      const count = async (db) => {
        const out = {};
        for (const t of TABLES) out[t] = Number((await admin.query(`SELECT COUNT(*) AS n FROM \`${db}\`.\`${t}\``))[0][0].n);
        return out;
      };
      const live = await count('LibraryDB');
      const restored = await count(scratch);
      const diffs = compareCounts(live, restored);
      if (diffs.length) throw new Error('restore check FAILED: ' + diffs.join('; '));
      console.log('restore check passed:', JSON.stringify(restored));
    } finally {
      await admin.query(`DROP DATABASE IF EXISTS \`${scratch}\``).catch(() => {});
      await admin.end();
    }
  }
}

module.exports = { backupFileName, filesToPrune, dumpLooksComplete, compareCounts };

if (require.main === module) main().catch((e) => { console.error('BACKUP FAILED:', e.message); process.exitCode = 1; });
