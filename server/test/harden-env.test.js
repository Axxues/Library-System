// Pure helpers of scripts/harden-env.js: .env editing, secret generation, least-privilege grants.
const test = require('node:test');
const assert = require('node:assert');
const { setEnvValues, randomSecret, grantStatements, needsNewJwtSecret } = require('../scripts/harden-env');

test('setEnvValues updates existing keys, appends new ones and keeps everything else', () => {
  const out = setEnvValues('# comment\nDB_USER=root\nPORT=4000\n', { DB_USER: 'library_app', DB_ADMIN_USER: 'root' });
  assert.strictEqual(out, '# comment\nDB_USER=library_app\nPORT=4000\nDB_ADMIN_USER=root\n');
});

test('setEnvValues keeps an empty value as KEY= and survives CRLF files', () => {
  const out = setEnvValues('DB_PASSWORD=\r\nPORT=4000\r\n', { DB_ADMIN_PASSWORD: '' });
  assert.ok(out.includes('DB_ADMIN_PASSWORD=') && out.includes('DB_PASSWORD=') && out.includes('PORT=4000'));
});

test('randomSecret is long, url-safe and different every time', () => {
  const a = randomSecret(32);
  const b = randomSecret(32);
  assert.ok(a.length >= 32 && /^[A-Za-z0-9_-]+$/.test(a));
  assert.notStrictEqual(a, b);
});

test('needsNewJwtSecret flags short, missing and placeholder secrets only', () => {
  assert.strictEqual(needsNewJwtSecret(''), true);
  assert.strictEqual(needsNewJwtSecret('a'.repeat(16)), true);
  assert.strictEqual(needsNewJwtSecret('change-me-please-change-me-please-123'), true);
  assert.strictEqual(needsNewJwtSecret(randomSecret(48)), false);
});

test('the application account gets data rights on LibraryDB only, no DDL or admin rights', () => {
  const sql = grantStatements('LibraryDB', 'library_app', 'localhost').join('\n');
  assert.match(sql, /GRANT SELECT, INSERT, UPDATE ON `LibraryDB`\.\* TO 'library_app'@'localhost'/);
  assert.ok(!/ALL PRIVILEGES|CREATE|DROP|ALTER|GRANT OPTION|\*\.\*/.test(sql.replace(/GRANT SELECT, INSERT, UPDATE ON `LibraryDB`\.\* TO/, '')));
});
