// Admin-level DB credentials for maintenance tooling (backups, test-database setup, restores).
// The running API uses the limited DB_USER; tooling that must create/drop databases or dump
// everything uses DB_ADMIN_USER / DB_ADMIN_PASSWORD, falling back to DB_USER / DB_PASSWORD.
const test = require('node:test');
const assert = require('node:assert');
const { adminConfig } = require('../scripts/db-admin');

test('admin credentials take precedence over the app credentials', () => {
  const c = adminConfig({ DB_HOST: 'h', DB_PORT: '3307', DB_USER: 'app', DB_PASSWORD: 'p', DB_ADMIN_USER: 'root', DB_ADMIN_PASSWORD: 'rp' });
  assert.deepStrictEqual(c, { host: 'h', port: 3307, user: 'root', password: 'rp' });
});

test('an empty admin password is honoured (not replaced by the app password)', () => {
  const c = adminConfig({ DB_USER: 'app', DB_PASSWORD: 'p', DB_ADMIN_USER: 'root', DB_ADMIN_PASSWORD: '' });
  assert.strictEqual(c.password, '');
});

test('falls back to the app credentials, then to root with no password', () => {
  assert.deepStrictEqual(adminConfig({ DB_USER: 'app', DB_PASSWORD: 'p' }), { host: '127.0.0.1', port: 3306, user: 'app', password: 'p' });
  assert.deepStrictEqual(adminConfig({}), { host: '127.0.0.1', port: 3306, user: 'root', password: '' });
});
