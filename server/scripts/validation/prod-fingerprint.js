'use strict';
// Proves the validation run left the live system alone.
// Usage: node scripts/validation/prod-fingerprint.js snapshot|verify
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });
const mysql = require('mysql2/promise');
const { TMP_DIR } = require('./config');

const TABLES = ['Users', 'Patrons', 'Books', 'BookCopies', 'Loans', 'Logs'];
const MODEL = path.join(__dirname, '..', '..', 'ml', 'artifacts', 'model.json');
const SNAPSHOT = path.join(TMP_DIR, 'prod-fingerprint.json');

async function fingerprint() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: 'LibraryDB',
  });
  try {
    const counts = {};
    for (const t of TABLES) {
      const [rows] = await conn.query(`SELECT COUNT(*) AS n FROM \`${t}\``);
      counts[t] = Number(rows[0].n);
    }
    const modelSha256 = fs.existsSync(MODEL)
      ? crypto.createHash('sha256').update(fs.readFileSync(MODEL)).digest('hex')
      : null;
    return { counts, modelSha256 };
  } finally {
    await conn.end();
  }
}

function diff(before, after) {
  const out = [];
  for (const t of TABLES) {
    if (before.counts[t] !== after.counts[t]) out.push(`${t}: ${before.counts[t]} -> ${after.counts[t]}`);
  }
  if (before.modelSha256 !== after.modelSha256) out.push('model.json hash changed');
  return out;
}

module.exports = { fingerprint, diff };

if (require.main === module) {
  (async () => {
    const mode = process.argv[2];
    const now = await fingerprint();
    if (mode === 'snapshot') {
      fs.mkdirSync(TMP_DIR, { recursive: true });
      fs.writeFileSync(SNAPSHOT, JSON.stringify(now, null, 2));
      console.log('snapshot written', SNAPSHOT, JSON.stringify(now.counts));
    } else if (mode === 'verify') {
      const changes = diff(JSON.parse(fs.readFileSync(SNAPSHOT, 'utf8')), now);
      if (changes.length) { console.log('CHANGED:\n  ' + changes.join('\n  ')); process.exitCode = 1; }
      else console.log('unchanged', JSON.stringify(now.counts));
    } else {
      console.error('usage: prod-fingerprint.js snapshot|verify'); process.exitCode = 2;
    }
  })().catch((e) => { console.error(e.message); process.exitCode = 1; });
}
