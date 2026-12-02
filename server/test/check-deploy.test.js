// Pure decision functions of the deployment readiness check.
const test = require('node:test');
const assert = require('node:assert');
const c = require('../scripts/check-deploy');

const status = (r) => r.status;

test('JWT secret: strong passes, short or placeholder fails', () => {
  assert.strictEqual(status(c.checkJwtSecret('x'.repeat(5))), 'FAIL');
  assert.strictEqual(status(c.checkJwtSecret('Zk3_' + 'q9Lm'.repeat(12))), 'PASS');
});

test('database account: root or an empty password fails, the limited account passes', () => {
  assert.strictEqual(status(c.checkDbAccount('root', '')), 'FAIL');
  assert.strictEqual(status(c.checkDbAccount('library_app', '')), 'FAIL');
  assert.strictEqual(status(c.checkDbAccount('library_app', 'longrandompassword123456')), 'PASS');
});

test('client build: present passes, missing fails with the build command', () => {
  assert.strictEqual(status(c.checkClientBuild(true)), 'PASS');
  const r = c.checkClientBuild(false);
  assert.strictEqual(r.status, 'FAIL');
  assert.match(r.detail, /npm run build/);
});

test('backup freshness: under 36 hours passes, older warns, none fails', () => {
  assert.strictEqual(status(c.checkBackupAge(2 * 3600e3)), 'PASS');
  assert.strictEqual(status(c.checkBackupAge(50 * 3600e3)), 'WARN');
  assert.strictEqual(status(c.checkBackupAge(null)), 'FAIL');
});

test('HTTPS and demo accounts are advisory (WARN), never a hard failure', () => {
  assert.strictEqual(status(c.checkHttps(false)), 'WARN');
  assert.strictEqual(status(c.checkHttps(true)), 'PASS');
  assert.strictEqual(status(c.checkDemoAccounts(true)), 'WARN');
  assert.strictEqual(status(c.checkDemoAccounts(false)), 'PASS');
});

test('summarize returns a non-zero exit code only when something FAILs', () => {
  assert.strictEqual(c.exitCode([{ status: 'PASS' }, { status: 'WARN' }]), 0);
  assert.strictEqual(c.exitCode([{ status: 'PASS' }, { status: 'FAIL' }]), 1);
});
