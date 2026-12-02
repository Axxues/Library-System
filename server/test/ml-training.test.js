const test = require('node:test');
const assert = require('node:assert');
const { evaluateTraining, createTrainingController } = require('../ml/training');

const NOW = Date.parse('2026-12-10T12:00:00Z');
const DAY = 86400000;
const enough = {
  now: NOW,
  trainedAt: NOW - DAY,
  totalLoans: 50,
  patrons: 10,
  books: 10,
  newLoans: 20,
  lastAttemptAt: null,
};

test('holds off while the library has too little completed-loan data', () => {
  assert.deepStrictEqual(evaluateTraining({ ...enough, totalLoans: 19 }), { due: false, reason: 'insufficient-loans' });
  assert.deepStrictEqual(evaluateTraining({ ...enough, patrons: 2 }), { due: false, reason: 'insufficient-patrons' });
  assert.deepStrictEqual(evaluateTraining({ ...enough, books: 4 }), { due: false, reason: 'insufficient-books' });
});

test('waits for enough new completed loans before retraining', () => {
  assert.deepStrictEqual(evaluateTraining({ ...enough, newLoans: 9 }), { due: false, reason: 'not-enough-new-loans' });
  assert.deepStrictEqual(evaluateTraining({ ...enough, newLoans: 10 }), { due: true, reason: 'new-loans' });
});

test('trains immediately when no usable model exists and the data guard passes', () => {
  assert.deepStrictEqual(evaluateTraining({ ...enough, trainedAt: null }), { due: true, reason: 'no-model' });
});

test('labels a stale model with fresh loans as a stale-model retrain', () => {
  assert.deepStrictEqual(evaluateTraining({ ...enough, trainedAt: NOW - 3 * DAY }), { due: true, reason: 'stale-model' });
  assert.deepStrictEqual(evaluateTraining({ ...enough, trainedAt: NOW - 3 * DAY, newLoans: 0 }), { due: false, reason: 'not-enough-new-loans' });
});

test('a recent attempt suppresses another run during the cooldown', () => {
  assert.deepStrictEqual(evaluateTraining({ ...enough, lastAttemptAt: NOW - 3600000 }), { due: false, reason: 'cooldown' });
});

function controller(overrides = {}) {
  return createTrainingController({
    enabled: true,
    log: { log() {}, error() {} },
    getTrainedAt: () => null,
    getStats: async () => ({ totalLoans: 50, patrons: 10, books: 10, newLoans: 50 }),
    run: async () => {},
    ...overrides,
  });
}

test('does not run the trainer when the data guard rejects', async () => {
  let runs = 0;
  const c = controller({
    getStats: async () => ({ totalLoans: 3, patrons: 1, books: 2, newLoans: 3 }),
    run: async () => { runs++; },
  });
  const result = await c.maybeRetrain();
  assert.deepStrictEqual(result, { started: false, due: false, reason: 'insufficient-loans' });
  assert.strictEqual(runs, 0);
});

test('starts one run and reports success', async () => {
  let runs = 0;
  const c = controller({ run: async () => { runs++; } });
  const result = await c.maybeRetrain({ reason: 'return' });
  assert.strictEqual(result.started, true);
  assert.strictEqual(result.ok, true);
  assert.strictEqual(result.reason, 'no-model');
  assert.strictEqual(runs, 1);
  assert.strictEqual(c.status().lastResult.ok, true);
});

test('only one training run can be in flight', async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  let runs = 0;
  const c = controller({ run: async () => { runs++; await gate; } });
  const first = c.maybeRetrain();
  const second = await c.maybeRetrain();
  assert.deepStrictEqual(second, { started: false, reason: 'running' });
  release();
  assert.strictEqual((await first).ok, true);
  assert.strictEqual(runs, 1);
});

test('records a failed run without throwing to the caller', async () => {
  const c = controller({ run: async () => { throw new Error('python missing'); } });
  const result = await c.maybeRetrain();
  assert.strictEqual(result.started, false);
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.error, 'python missing');
  assert.strictEqual(c.status().lastResult.error, 'python missing');
});

test('the auto-train switch disables all runs', async () => {
  let runs = 0;
  const c = controller({ enabled: false, run: async () => { runs++; } });
  assert.deepStrictEqual(await c.maybeRetrain(), { started: false, reason: 'disabled' });
  assert.strictEqual(runs, 0);
});
