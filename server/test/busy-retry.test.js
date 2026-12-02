// Client retry helper for "server busy" (503) answers, tested from the server suite via dynamic import.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const load = () => import(pathToFileURL(path.resolve(__dirname, '../../client/src/lib/busy-retry.js')).href);
const busy = () => new Error('server busy, try again');
const noSleep = async () => {};

test('retries a busy answer and returns the eventual result, reporting each wait', async () => {
  const { withBusyRetry } = await load();
  let calls = 0;
  const seen = [];
  const out = await withBusyRetry(async () => { calls += 1; if (calls < 3) throw busy(); return 'ok'; }, { sleep: noSleep, onBusy: (i) => seen.push(i.attempt) });
  assert.strictEqual(out, 'ok');
  assert.strictEqual(calls, 3);
  assert.deepStrictEqual(seen, [1, 2]);
});

test('gives up after the configured attempts and rethrows the busy error', async () => {
  const { withBusyRetry, isBusyError } = await load();
  let calls = 0;
  await assert.rejects(() => withBusyRetry(async () => { calls += 1; throw busy(); }, { attempts: 4, sleep: noSleep }), (e) => isBusyError(e));
  assert.strictEqual(calls, 4);
});

test('other errors are not retried', async () => {
  const { withBusyRetry } = await load();
  let calls = 0;
  await assert.rejects(() => withBusyRetry(async () => { calls += 1; throw new Error('unreachable'); }, { sleep: noSleep }), /unreachable/);
  assert.strictEqual(calls, 1);
});

test('waits use growing delays', async () => {
  const { withBusyRetry } = await load();
  const waits = [];
  await assert.rejects(() => withBusyRetry(async () => { throw busy(); }, { attempts: 4, delaysMs: [10, 20, 40], sleep: async (ms) => { waits.push(ms); } }));
  assert.deepStrictEqual(waits, [10, 20, 40]);
});
