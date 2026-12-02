'use strict';
// Shared constants for the thesis-validation harness. Everything here targets
// the isolated test database and a second API instance, never the live system.
const os = require('node:os');
const path = require('node:path');

const TEST_DB = 'LibraryDB_test';
const TEST_PORT = 4001;
const CLIENT_PORT = 5180;
const TEST_BASE = `http://localhost:${TEST_PORT}`;
const TMP_DIR = process.env.VALIDATION_TMP || path.join(os.tmpdir(), 'library-validation');
const RESULTS_DIR = path.join(TMP_DIR, 'results');
const MODEL_FULL = path.join(TMP_DIR, 'model-full.json');
const BANNER = 'SYNTHETIC DATA - NOT THESIS RESULTS (pipeline verification only)';

function assertTestDb(name) {
  if (String(name).toLowerCase() !== TEST_DB.toLowerCase()) {
    throw new Error(`refusing to touch "${name}": validation scripts may only write to the test database ${TEST_DB}`);
  }
}

const path2 = require('node:path');
const PROD_ARTIFACT = path2.resolve(__dirname, '..', '..', 'ml', 'artifacts', 'model.json');

function assertNotProdArtifact(p) {
  if (path2.resolve(String(p)).toLowerCase() === PROD_ARTIFACT.toLowerCase()) {
    throw new Error('refusing to write the production model artifact ' + PROD_ARTIFACT);
  }
}

module.exports = { assertNotProdArtifact, TEST_DB, TEST_PORT, CLIENT_PORT, TEST_BASE, TMP_DIR, RESULTS_DIR, MODEL_FULL, BANNER, assertTestDb };
