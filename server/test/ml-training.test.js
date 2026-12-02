const test = require('node:test');
const assert = require('node:assert');
const { evaluateTraining, createTrainingController, trainerAvailability } = require('../ml/training');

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
    log: { log() {}, error() {}, warn() {} },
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

// A hosting tier without Python must go quiet after the first failure instead of
// logging the same spawn error every six hours for the life of the service.
test('a missing interpreter disables further attempts instead of retrying forever', async () => {
  let runs = 0;
  const c = controller({
    run: async () => { runs++; const e = new Error('spawn python ENOENT'); e.code = 'ENOENT'; throw e; },
  });
  const first = await c.maybeRetrain();
  assert.strictEqual(first.ok, false);
  assert.strictEqual(c.status().disabled, true);
  assert.strictEqual(c.status().fatal, 'ENOENT');

  const second = await c.maybeRetrain();
  assert.deepStrictEqual(second, { started: false, reason: 'trainer-unavailable', detail: 'ENOENT' });
  assert.strictEqual(runs, 1, 'the trainer is not spawned again');
});

test('a recoverable training failure keeps retrying after the cooldown', async () => {
  let runs = 0;
  let clock = NOW;
  const c = controller({
    now: () => clock,
    run: async () => { runs++; throw new Error('trainer exited 1'); },
  });
  await c.maybeRetrain();
  assert.strictEqual(runs, 1);
  assert.strictEqual(c.status().disabled, false, 'a failed fit is not a permanent failure');

  // The failed attempt still starts the cooldown, so the next check inside the
  // window is a no-op and the one after it tries again.
  assert.deepStrictEqual(await c.maybeRetrain(), { started: false, due: false, reason: 'cooldown' });
  clock += 7 * 60 * 60 * 1000;
  await c.maybeRetrain();
  assert.strictEqual(runs, 2);
});

test('trainerAvailability reports why the in-process trainer is off', () => {
  assert.deepStrictEqual(trainerAvailability({ ML_AUTO_TRAIN: '0' }), { available: false, reason: 'disabled' });

  const missing = trainerAvailability({ ML_PYTHON: 'definitely-not-a-python-binary' });
  assert.strictEqual(missing.available, false);
  assert.strictEqual(missing.reason, 'python-missing');

  const ready = trainerAvailability({ ML_PYTHON: process.execPath });
  assert.strictEqual(ready.available, true);
  assert.strictEqual(ready.reason, 'ready');
});
