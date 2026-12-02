'use strict';
/*
 * One-time hardening of server/.env for a real deployment:
 *   - creates a limited MySQL account (library_app: SELECT/INSERT/UPDATE on LibraryDB only) and
 *     switches the API to it; the old (admin) credentials move to DB_ADMIN_USER/DB_ADMIN_PASSWORD
 *     for maintenance tooling (backups, test setup)
 *   - replaces a short or placeholder JWT_SECRET with a random one (existing logins are signed out)
 *   - pins ML_PYTHON to the Python that has the recommender dependencies
 * The previous .env is copied outside the repository first. Secrets are never printed.
 * Usage: node scripts/harden-env.js [--dry-run]
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const APP_USER = 'library_app';
const APP_HOST = 'localhost';
const SAFE = /^[A-Za-z0-9_]+$/;

function randomSecret(bytes = 32) {
  return crypto.randomBytes(bytes).toString('base64url');
}

function needsNewJwtSecret(value) {
  const v = String(value || '');
  return v.length < 32 || /change[-_ ]?me|secret|password|example|test/i.test(v);
}

function setEnvValues(text, updates) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  if (lines[lines.length - 1] === '') lines.pop();
  const seen = new Set();
  const out = lines.map((line) => {
    const m = /^([A-Za-z_][A-Za-z0-9_]*)=/.exec(line);
    if (m && Object.prototype.hasOwnProperty.call(updates, m[1])) { seen.add(m[1]); return `${m[1]}=${updates[m[1]]}`; }
    return line;
  });
  for (const [k, v] of Object.entries(updates)) if (!seen.has(k)) out.push(`${k}=${v}`);
  return out.join(eol) + eol;
}

function grantStatements(db, user, host) {
  if (![db, user, host].every((s) => SAFE.test(s))) throw new Error('unsafe identifier');
  return [`GRANT SELECT, INSERT, UPDATE ON \`${db}\`.* TO '${user}'@'${host}'`];
}

function findPython() {
  const out = execFileSync('where.exe', ['python'], { encoding: 'utf8' }).split(/\r?\n/).filter(Boolean);
  return out.find((p) => !/WindowsApps/i.test(p)) || out[0];
}

async function main() {
  const envPath = path.join(__dirname, '..', '.env');
  require('dotenv').config({ path: envPath });
  const dry = process.argv.includes('--dry-run');
  const original = fs.readFileSync(envPath, 'utf8');
  const updates = {};
  const log = [];

  const { adminConfig } = require('./db-admin');
  const admin = adminConfig();
  if (process.env.DB_USER !== APP_USER) {
    const password = randomSecret(24);
    if (!dry) {
      const mysql = require('mysql2/promise');
      const conn = await mysql.createConnection(admin);
      try {
        await conn.query('CREATE USER IF NOT EXISTS ?@? IDENTIFIED BY ?', [APP_USER, APP_HOST, password]);
        await conn.query('ALTER USER ?@? IDENTIFIED BY ?', [APP_USER, APP_HOST, password]);
        for (const g of grantStatements(process.env.DB_NAME || 'LibraryDB', APP_USER, APP_HOST)) await conn.query(g);
        await conn.query('FLUSH PRIVILEGES');
      } finally { await conn.end(); }
    }
    Object.assign(updates, { DB_ADMIN_USER: admin.user, DB_ADMIN_PASSWORD: admin.password, DB_USER: APP_USER, DB_PASSWORD: password });
    log.push(`database: API switches from "${admin.user}" to limited account "${APP_USER}"; old credentials kept as DB_ADMIN_*`);
  } else log.push('database: already using the limited account');

  if (needsNewJwtSecret(process.env.JWT_SECRET)) { updates.JWT_SECRET = randomSecret(48); log.push('JWT_SECRET: replaced with a random 64-character secret (all staff must sign in again)'); }
  else log.push('JWT_SECRET: already strong');

  if (!process.env.ML_PYTHON) { try { updates.ML_PYTHON = findPython(); log.push('ML_PYTHON: pinned to ' + updates.ML_PYTHON); } catch { log.push('ML_PYTHON: python not found (recommender retraining will be unavailable)'); } }

  console.log(log.join('\n'));
  if (dry || !Object.keys(updates).length) { console.log(dry ? '(dry run: nothing written)' : 'nothing to change'); return; }
  const backupDir = path.join(os.homedir(), 'library-env-backup');
  fs.mkdirSync(backupDir, { recursive: true });
  const backup = path.join(backupDir, `env-${Date.now()}.txt`);
  fs.writeFileSync(backup, original);
  fs.writeFileSync(envPath, setEnvValues(original, updates));
  console.log('previous .env saved to', backup);
}

module.exports = { setEnvValues, randomSecret, grantStatements, needsNewJwtSecret };

if (require.main === module) main().catch((e) => { console.error('HARDEN FAILED:', e.message); process.exitCode = 1; });
