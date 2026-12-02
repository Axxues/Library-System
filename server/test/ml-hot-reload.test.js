const test = require('node:test');
const assert = require('node:assert');
const { createModelCache } = require('../ml/features');

test('reuses the model while the artifact mtime is unchanged', () => {
  let loads = 0;
  let mtime = 100;
  const getModel = createModelCache({
    load: () => ({ version: ++loads }),
    getMtime: () => mtime,
  });
  assert.strictEqual(getModel().version, 1);
  assert.strictEqual(getModel().version, 1);
  assert.strictEqual(loads, 1);
});

test('reloads after the artifact is replaced', () => {
  let loads = 0;
  let mtime = 100;
  const getModel = createModelCache({
    load: () => ({ version: ++loads }),
    getMtime: () => mtime,
  });
  assert.strictEqual(getModel().version, 1);
  mtime = 200;
  assert.strictEqual(getModel().version, 2);
  assert.strictEqual(loads, 2);
});

test('picks up an artifact that did not exist at startup', () => {
  let loads = 0;
  let mtime = 0;
  const getModel = createModelCache({
    load: () => (mtime === 0 ? null : { version: ++loads }),
    getMtime: () => mtime,
  });
  assert.strictEqual(getModel(), null);
  mtime = 300;
  assert.strictEqual(getModel().version, 1);
});
