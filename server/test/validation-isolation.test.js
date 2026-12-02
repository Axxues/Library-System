// Pure tests for the validation harness isolation guards (no API, no DB).
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const SERVER_ROOT = path.resolve(__dirname, '..');

test('assertTestDb refuses the real database and accepts the test database', () => {
  const { assertTestDb } = require('../scripts/validation/config');
  assert.throws(() => assertTestDb('LibraryDB'), /test database/);
  assert.doesNotThrow(() => assertTestDb('LibraryDB_test'));
  // MySQL on Windows reports database names lowercased.
  assert.doesNotThrow(() => assertTestDb('librarydb_test'));
  assert.throws(() => assertTestDb('librarydb'), /test database/);
});

test('rewriteDbName renames every bare LibraryDB and is idempotent', () => {
  const { rewriteDbName } = require('../scripts/validation/setup-test-db');
  const sql = 'CREATE DATABASE IF NOT EXISTS LibraryDB CHARACTER SET utf8mb4;\nUSE LibraryDB;';
  const once = rewriteDbName(sql, 'LibraryDB_test');
  assert.ok(!/\bLibraryDB\b/.test(once.replace(/LibraryDB_test/g, '')));
  assert.ok(once.includes('USE LibraryDB_test;'));
  assert.strictEqual(rewriteDbName(once, 'LibraryDB_test'), once);
});

function modelPathWith(env) {
  return execFileSync(process.execPath, ['-e', "console.log(require('./ml/model').MODEL_PATH)"], {
    cwd: SERVER_ROOT,
    env: { ...process.env, ML_MODEL_PATH: '', ...env },
    encoding: 'utf8',
  }).trim();
}

test('ML_MODEL_PATH overrides the artifact path', () => {
  assert.strictEqual(modelPathWith({ ML_MODEL_PATH: 'C:\\tmp\\x.json' }), path.resolve('C:\\tmp\\x.json'));
});

test('MODEL_PATH defaults to the production artifact when ML_MODEL_PATH is unset', () => {
  assert.ok(modelPathWith({}).endsWith(path.join('artifacts', 'model.json')));
});

test('assertNotProdArtifact refuses the production model artifact', () => {
  const { assertNotProdArtifact } = require('../scripts/validation/config');
  assert.throws(() => assertNotProdArtifact(path.join(SERVER_ROOT, 'ml', 'artifacts', 'model.json')), /production/);
  assert.doesNotThrow(() => assertNotProdArtifact(path.join(SERVER_ROOT, 'tmp-model.json')));
});
