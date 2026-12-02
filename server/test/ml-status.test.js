// test/ml-status.test.js — the admin training-status surface is read-only and admin-only.
const test = require('node:test');
const assert = require('node:assert');

const BASE = process.env.TEST_BASE || 'http://localhost:4000';

async function login(username, password) {
  const r = await fetch(BASE + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  return (await r.json()).token;
}

const status = (token) =>
  fetch(BASE + '/api/ml/status', { headers: token ? { Authorization: 'Bearer ' + token } : {} });

test('only an admin can read the training status', async () => {
  assert.strictEqual((await status()).status, 401);
  assert.strictEqual((await status(await login('staff1', 'staff123'))).status, 403);
  assert.strictEqual((await status(await login('admin', 'admin123'))).status, 200);
});

test('the status payload explains what is served and whether a run is due', async () => {
  const r = await status(await login('admin', 'admin123'));
  const body = await r.json();

  assert.ok(['model', 'baseline'].includes(body.serving), 'serving is model or baseline');
  assert.strictEqual(typeof body.autoTrain, 'boolean');
  assert.strictEqual(typeof body.model.loaded, 'boolean');
  assert.strictEqual(typeof body.artifact.present, 'boolean');

  for (const key of ['totalLoans', 'patrons', 'books', 'newLoans']) {
    assert.strictEqual(typeof body.data[key], 'number', `${key} is a number`);
  }
  assert.strictEqual(typeof body.decision.due, 'boolean');
  assert.strictEqual(typeof body.decision.reason, 'string');

  const t = body.thresholds;
  for (const key of ['minTotalLoans', 'minPatrons', 'minBooks', 'minNewLoans', 'cooldownMs', 'maxAgeMs']) {
    assert.ok(t[key] > 0, `${key} is a positive threshold`);
  }
  assert.ok(['ready', 'disabled', 'python-missing', 'trainer-missing'].includes(body.trainer.reason));
  assert.strictEqual(typeof body.training.running, 'boolean');
});

// The page polls this endpoint; it must never start a fit or touch the artifact.
test('reading the status does not change the artifact', async () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const { MODEL_PATH } = require('../ml/model');
  const before = fs.existsSync(MODEL_PATH) ? fs.statSync(MODEL_PATH).mtimeMs : null;

  const token = await login('admin', 'admin123');
  for (let i = 0; i < 3; i++) assert.strictEqual((await status(token)).status, 200);

  const after = fs.existsSync(MODEL_PATH) ? fs.statSync(MODEL_PATH).mtimeMs : null;
  assert.strictEqual(after, before, 'model artifact untouched');
  assert.ok(path.isAbsolute(MODEL_PATH));
});
