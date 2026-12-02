const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { recommendWithModel, loadModel } = require('../ml/model');

test('model scoring ranks a known vector first', () => {
  const model = { version:1, userIds:[7], itemIds:[1,2], userVectors:[[1,0]], itemVectors:[[1,0],[0,1]], metadata:{}, popularity:{1:0,2:0} };
  const catalog = [{id:1,author:'X',genre:'G'},{id:2,author:'Y',genre:'H'}];
  assert.deepStrictEqual(recommendWithModel({ patronId:7, scannedBookId:null, catalog, historyIds:[], model, k:1 }), [1]);
});
test('falls back without a model or for unknown patron', () => {
  const catalog = [{id:1,author:'X',genre:'G'},{id:2,author:'X',genre:'G'}];
  // Scan book 1 so the baseline excludes it, mirroring a real scan event.
  assert.deepStrictEqual(recommendWithModel({ patronId:99, scannedBookId:1, catalog, historyIds:[], model:null, k:1 }), [2]);
});
test('never returns scanned or previously borrowed books', () => {
  const model = { version:1, userIds:[7], itemIds:[1,2,3], userVectors:[[1,0]], itemVectors:[[1,0],[0,1],[1,1]], metadata:{}, popularity:{} };
  const catalog = [{id:1,author:'X',genre:'G'},{id:2,author:'Y',genre:'H'},{id:3,author:'Z',genre:'I'}];
  const out = recommendWithModel({ patronId:7, scannedBookId:2, catalog, historyIds:[1], model, k:2 });
  assert.ok(!out.includes(1) && !out.includes(2));
});

test('an all-zero user vector falls back to co-borrow baseline', () => {
  const model = { version:1, userIds:[7], itemIds:[1,2], userVectors:[[0,0]], itemVectors:[[1,0],[0,1]], metadata:{}, popularity:{1:0,2:0} };
  const catalog = [{id:1,author:'X',genre:'G'},{id:2,author:'Y',genre:'H'}];
  const out = recommendWithModel({ patronId:7, scannedBookId:null, catalog, historyIds:[], model, coBorrow:{2:10}, popularity:{}, k:1 });
  assert.deepStrictEqual(out, [2]);
});

// Supplementary coverage for the full scoring contract.
test('weights dot, author, genre and capped popularity exactly', () => {
  const model = { version:1, userIds:[7], itemIds:[10,11,12], userVectors:[[2,0]], itemVectors:[[0.5,0],[0.5,0],[0,1]], metadata:{}, popularity:{11:9,12:1} };
  const catalog = [{id:10,author:'A',genre:'G'},{id:11,author:'A',genre:'H'},{id:12,author:'B',genre:'G'}];
  // 11: dot 1 + 0.5 author + 0.05*min(9,5) = 1.75; 12: dot 0 + 0.25 genre + 0.05 = 0.30
  assert.deepStrictEqual(recommendWithModel({ patronId:7, scannedBookId:10, catalog, historyIds:[], model, k:2 }), [11,12]);
});
test('live popularity overrides the artifact snapshot in the ML branch', () => {
  const model = { version:1, userIds:[7], itemIds:[1,2], userVectors:[[1,0]], itemVectors:[[1,0],[1,0]], metadata:{}, popularity:{1:0,2:5} };
  const catalog = [{id:1,author:'X',genre:'G'},{id:2,author:'Y',genre:'H'}];
  const live = {1:5,2:0};
  // Stale artifact alone would rank 2; current DB counts rank 1.
  assert.deepStrictEqual(recommendWithModel({ patronId:7, scannedBookId:null, catalog, historyIds:[], model, k:2, popularity:live }), [1,2]);
  assert.deepStrictEqual(recommendWithModel({ patronId:7, scannedBookId:null, catalog, historyIds:[], model, k:2 }), [2,1]);
});
test('breaks score ties by higher dot before lower id', () => {
  const model = { version:1, userIds:[7], itemIds:[1,2], userVectors:[[1,0]], itemVectors:[[0,1],[0.25,0]], metadata:{}, popularity:{1:5,2:0} };
  const catalog = [{id:1,author:'X',genre:'G'},{id:2,author:'Y',genre:'H'}];
  assert.deepStrictEqual(recommendWithModel({ patronId:7, scannedBookId:null, catalog, historyIds:[], model, k:2 }), [2,1]);
});
test('breaks exact ties by lower id', () => {
  const model = { version:1, userIds:[7], itemIds:[3,1,2], userVectors:[[1,0]], itemVectors:[[1,0],[1,0],[1,0]], metadata:{}, popularity:{} };
  const catalog = [{id:3,author:'X',genre:'G'},{id:1,author:'Y',genre:'H'},{id:2,author:'Z',genre:'I'}];
  assert.deepStrictEqual(recommendWithModel({ patronId:7, scannedBookId:null, catalog, historyIds:[], model, k:3 }), [1,2,3]);
});
test('returns five recommendations by default', () => {
  const ids = [1,2,3,4,5,6,7];
  const model = { version:1, userIds:[7], itemIds:ids, userVectors:[[1,0]], itemVectors:ids.map(() => [1,0]), metadata:{}, popularity:{} };
  const catalog = ids.map((id) => ({ id, author:`A${id}`, genre:`G${id}` }));
  assert.deepStrictEqual(recommendWithModel({ patronId:7, scannedBookId:null, catalog, historyIds:[], model }), [1,2,3,4,5]);
});
test('falls back when the known model has no vector for the patron', () => {
  const model = { version:1, userIds:[7], itemIds:[1,2], userVectors:[[1,0]], itemVectors:[[1,0],[0,1]], metadata:{}, popularity:{} };
  const catalog = [{id:1,author:'X',genre:'G'},{id:2,author:'X',genre:'G'}];
  assert.deepStrictEqual(recommendWithModel({ patronId:99, scannedBookId:1, catalog, historyIds:[], model, k:1 }), [2]);
});

test('no-scan fallback does not silently exclude a catalog book', () => {
  const catalog = [{id:1,author:'X',genre:'G'},{id:2,author:'X',genre:'G'}];
  const model = { version:1, userIds:[7], itemIds:[1,2], userVectors:[[1,0]], itemVectors:[[1,0],[0,1]], metadata:{}, popularity:{} };
  // With no scan, the baseline has no reason to drop book 1: k:1 must return it
  // for both fallback paths (no model, and unknown patron).
  assert.deepStrictEqual(recommendWithModel({ patronId:99, scannedBookId:null, catalog, historyIds:[], model:null, k:1 }), [1]);
  assert.deepStrictEqual(recommendWithModel({ patronId:99, scannedBookId:null, catalog, historyIds:[], model, k:1 }), [1]);
});

test('string scannedBookId still excludes the scanned book', () => {
  const model = { version:1, userIds:[7], itemIds:[1,2,3], userVectors:[[1,0]], itemVectors:[[1,0],[0,1],[1,1]], metadata:{}, popularity:{} };
  const catalog = [{id:1,author:'X',genre:'G'},{id:2,author:'Y',genre:'H'},{id:3,author:'Z',genre:'I'}];
  const out = recommendWithModel({ patronId:7, scannedBookId:'2', catalog, historyIds:[1], model, k:2 });
  assert.ok(!out.includes(1) && !out.includes(2));
  assert.deepStrictEqual(out, [3]);
});
test('fallback keeps co-borrow and popularity signals', () => {
  const catalog = [{id:1,author:'A',genre:'G'},{id:2,author:'B',genre:'H'}];
  const out = recommendWithModel({ patronId:99, scannedBookId:2, catalog, historyIds:[], model:null, coBorrow:{1:10}, popularity:{1:5}, k:1 });
  assert.deepStrictEqual(out, [1]);
});
test('numeric artifact ids match string catalog ids for vectors, metadata and popularity', () => {
  const model = { version: 1, userIds: ['7'], itemIds: [1, 2, 3], userVectors: [[1, 0]], itemVectors: [[1, 0], [0, 1], [0.5, 0.5]], metadata: { 1: { author: 'Y', genre: 'H' }, 3: { author: 'Z', genre: 'I' } }, popularity: { 3: 4 } };
  const catalog = [{ id: '1', author: 'Y', genre: 'H' }, { id: '2', author: 'X', genre: 'G' }, { id: '3', author: 'Z', genre: 'I' }];
  const out = recommendWithModel({ patronId: 7, scannedBookId: '1', catalog, historyIds: ['1'], model, k: 1 });
  assert.deepStrictEqual(out, ['3'], 'string ids must still receive the fitted vector and popularity signal');
});

test('loadModel returns null for missing, invalid JSON and invalid schema', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ml-model-'));
  try {
    assert.strictEqual(loadModel(path.join(dir, 'missing.json')), null);
    const badJson = path.join(dir, 'bad.json');
    fs.writeFileSync(badJson, '{not json');
    assert.strictEqual(loadModel(badJson), null);
    const badShape = path.join(dir, 'shape.json');
    fs.writeFileSync(badShape, JSON.stringify({ version:1, userIds:[1], userVectors:[] }));
    assert.strictEqual(loadModel(badShape), null);
  } finally {
    fs.rmSync(dir, { recursive:true, force:true });
  }
});
test('artifact is either a rejected synthetic demo or a loadable real model', () => {
  const artifactPath = path.join(__dirname, '..', 'ml', 'artifacts', 'model.json');
  const committed = JSON.parse(fs.readFileSync(artifactPath, 'utf8'));
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (message) => warnings.push(message);
  let loaded;
  try {
    loaded = loadModel();
  } finally {
    console.warn = originalWarn;
  }
  if (committed.synthetic === true) {
    assert.strictEqual(loaded, null, 'a synthetic artifact must never reach production scoring');
    assert.strictEqual(warnings.length, 1, 'one clear startup warning, not a warning per request');
    assert.match(warnings[0], /synthetic/i);
  } else {
    assert.ok(loaded, 'a real-trained artifact must load');
    assert.strictEqual(loaded.synthetic, false);
    assert.strictEqual(warnings.length, 0, 'a real artifact must not emit the synthetic warning');
    assert.ok(Array.isArray(loaded.userIds) && loaded.userIds.length > 0);
    assert.ok(Array.isArray(loaded.itemIds) && loaded.itemIds.length > 0);
  }
});

test('loadModel rejects a synthetic artifact and loads a real-trained one', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ml-model-synthetic-'));
  try {
    const base = { version: 1, userIds: [7], itemIds: [1, 2], userVectors: [[1, 0]], itemVectors: [[1, 0], [0, 1]], metadata: {}, popularity: {} };
    const syntheticFile = path.join(dir, 'synthetic.json');
    fs.writeFileSync(syntheticFile, JSON.stringify({ ...base, synthetic: true }));
    assert.strictEqual(loadModel(syntheticFile, { warn: false }), null);

    const realFile = path.join(dir, 'real.json');
    fs.writeFileSync(realFile, JSON.stringify({ ...base, synthetic: false }));
    const real = loadModel(realFile, { warn: false });
    assert.deepStrictEqual(real.userIds, [7]);
    assert.strictEqual(real.synthetic, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a synthetic artifact drives the baseline fallback', () => {
  const catalog = [{ id: 1, author: 'X', genre: 'G' }, { id: 2, author: 'X', genre: 'G' }];
  // loadModel returns null for synthetic data; recommendWithModel then scores
  // with the real scan context instead of the fabricated demo vectors.
  const model = { version: 1, synthetic: true, userIds: [7], itemIds: [1, 2], userVectors: [[1, 0]], itemVectors: [[1, 0], [0, 1]], metadata: {}, popularity: {} };
  const syntheticFile = path.join(os.tmpdir(), `ml-synthetic-fallback-${process.pid}.json`);
  fs.writeFileSync(syntheticFile, JSON.stringify(model));
  try {
    assert.strictEqual(loadModel(syntheticFile, { warn: false }), null);
    assert.deepStrictEqual(recommendWithModel({ patronId: 7, scannedBookId: 1, catalog, historyIds: [], model: loadModel(syntheticFile, { warn: false }), k: 1 }), [2]);
  } finally {
    fs.unlinkSync(syntheticFile);
  }
});

test('non-finite vector entries are rejected by loadModel and force a scoring fallback', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ml-model-bad-vector-'));
  try {
    const corrupt = { version:1, userIds:[7], itemIds:[1,2], userVectors:[[1,null]], itemVectors:[[1,0],[0,1]], metadata:{}, popularity:{} };
    const file = path.join(dir, 'corrupt.json');
    fs.writeFileSync(file, JSON.stringify(corrupt));
    assert.strictEqual(loadModel(file), null);

    // A corrupt model passed directly (bypassing loadModel) must not score
    // quietly with the null entry coerced to 0; it falls back to the baseline.
    const catalog = [{id:1,author:'X',genre:'G'},{id:2,author:'X',genre:'G'}];
    assert.deepStrictEqual(recommendWithModel({ patronId:7, scannedBookId:1, catalog, historyIds:[], model:corrupt, k:1 }), [2]);
  } finally {
    fs.rmSync(dir, { recursive:true, force:true });
  }
});
