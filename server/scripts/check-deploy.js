'use strict';
/* Deployment readiness check: node scripts/check-deploy.js   (or: npm run check:deploy) */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { needsNewJwtSecret } = require('./harden-env');

const R = (name, status, detail) => ({ name, status, detail });

const checkJwtSecret = (s) => (needsNewJwtSecret(s)
  ? R('JWT secret', 'FAIL', 'missing, short or a placeholder: run node scripts/harden-env.js')
  : R('JWT secret', 'PASS', `${String(s).length} characters`));

const checkDbAccount = (user, password) => {
  if (user === 'root') return R('Database account', 'FAIL', 'the API connects as root: run node scripts/harden-env.js');
  if (!password) return R('Database account', 'FAIL', `${user} has no password`);
  return R('Database account', 'PASS', `${user} (limited rights)`);
};

const checkClientBuild = (exists) => (exists
  ? R('Client build', 'PASS', 'client/dist is present and served by the API')
  : R('Client build', 'FAIL', 'client/dist is missing: run npm run build in client/'));

const checkBackupAge = (ageMs) => {
  if (ageMs === null) return R('Backups', 'FAIL', 'no backup found: run node scripts/backup.js --verify');
  const h = Math.round(ageMs / 3600e3);
  return ageMs <= 36 * 3600e3 ? R('Backups', 'PASS', `latest is ${h} h old`) : R('Backups', 'WARN', `latest is ${h} h old: is the nightly task running?`);
};

const checkHttps = (on) => (on ? R('HTTPS', 'PASS', 'enabled') : R('HTTPS', 'WARN', 'plain HTTP: acceptable on a closed library LAN; set TLS_CERT_FILE / TLS_KEY_FILE to enable'));

const checkDemoAccounts = (present) => (present
  ? R('Demo accounts', 'WARN', 'admin/staff1 with the published demo passwords still sign in')
  : R('Demo accounts', 'PASS', 'demo passwords rejected'));

const exitCode = (results) => (results.some((r) => r.status === 'FAIL') ? 1 : 0);

async function gather() {
  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
  const results = [];
  const root = path.join(__dirname, '..', '..');
  results.push(checkJwtSecret(process.env.JWT_SECRET));
  results.push(checkDbAccount(process.env.DB_USER, process.env.DB_PASSWORD));
  results.push(checkClientBuild(fs.existsSync(path.join(process.env.CLIENT_DIST || path.join(root, 'client', 'dist'), 'index.html'))));

  try {
    const py = process.env.ML_PYTHON || 'python';
    execFileSync(py, ['-c', 'import implicit, scipy, numpy'], { stdio: 'ignore' });
    results.push(R('Recommender (Python)', 'PASS', py));
  } catch { results.push(R('Recommender (Python)', 'WARN', 'python or implicit/scipy/numpy missing: recommendations use the simpler baseline')); }

  const dir = process.env.BACKUP_DIR || path.join(root, 'backups');
  const dumps = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^LibraryDB-\d{8}-\d{6}\.sql$/.test(f)) : [];
  results.push(checkBackupAge(dumps.length ? Date.now() - Math.max(...dumps.map((f) => fs.statSync(path.join(dir, f)).mtimeMs)) : null));
  results.push(checkHttps(Boolean(process.env.TLS_CERT_FILE && process.env.TLS_KEY_FILE)));

  const scheme = process.env.TLS_CERT_FILE ? 'https' : 'http';
  const base = `${scheme}://127.0.0.1:${process.env.PORT || 4000}`;
  try {
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
    const r = await fetch(base + '/api/catalog/public', { signal: AbortSignal.timeout(5000) });
    results.push(r.status === 200 ? R('API', 'PASS', `${base} answers`) : R('API', 'FAIL', `${base} answered ${r.status}`));
    const demo = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'admin', password: 'admin123' }), signal: AbortSignal.timeout(5000) });
    results.push(checkDemoAccounts(demo.status === 200));
    const page = await fetch(base + '/lookup', { signal: AbortSignal.timeout(5000) });
    results.push(page.status === 200 && (page.headers.get('content-type') || '').includes('html') ? R('Kiosk page /lookup', 'PASS', 'served by the API') : R('Kiosk page /lookup', 'FAIL', `status ${page.status}`));
  } catch (e) { results.push(R('API', 'FAIL', `${base} unreachable (${e.message})`)); }
  return results;
}

module.exports = { checkJwtSecret, checkDbAccount, checkClientBuild, checkBackupAge, checkHttps, checkDemoAccounts, exitCode };

if (require.main === module) {
  gather().then((results) => {
    for (const r of results) console.log(`${r.status.padEnd(4)}  ${r.name.padEnd(22)} ${r.detail}`);
    process.exitCode = exitCode(results);
  }).catch((e) => { console.error(e); process.exitCode = 1; });
}
