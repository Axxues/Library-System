// Recommendations must list titles that can actually be borrowed (thesis p.20: top available titles).
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

process.env.ML_MODEL_PATH = path.join(__dirname, 'does-not-exist-model.json'); // baseline ranker only
const { buildRecs } = require('../ml/features');

const books = [1, 2, 3, 4, 5, 6, 7, 8].map((id) => ({ id, author: 'A' + id, genre: 'G', title: 'T' + id }));

function stubTx({ available }) {
  const rules = [
    [/FROM Books$/, () => books],
    [/SELECT DISTINCT b\.id/, () => []],
    [/JOIN Loans l2/, () => []],
    [/LEFT JOIN Loans l ON/, () => [{ id: 1, n: 9 }, { id: 2, n: 8 }, { id: 3, n: 1 }]],
    [/FROM BookCopies c JOIN Books b ON b\.id=c\.bookId WHERE b\.archivedAt IS NULL AND c\.archivedAt IS NULL GROUP BY c\.bookId/, () => books.map((b) => ({ bookId: b.id, available: available.includes(b.id) ? 1 : 0 }))],
  ];
  return { conn: { query: async (sql) => { const hit = rules.find(([re]) => re.test(sql.trim())); if (!hit) throw new Error('unexpected SQL: ' + sql); return [hit[1]()]; } } };
}

test('titles with no available copy are not recommended and the list is back-filled', async () => {
  const recs = await buildRecs(stubTx({ available: [3, 4, 5, 6, 7, 8] }), 10, null);
  const ids = recs.map((r) => r.id);
  assert.ok(!ids.includes(1) && !ids.includes(2), `unavailable titles leaked: ${ids}`);
  assert.strictEqual(ids.length, 5);
});

test('with every title borrowed there is nothing to recommend', async () => {
  assert.deepStrictEqual(await buildRecs(stubTx({ available: [] }), 10, null), []);
});

test('the scanned title is excluded even though its last copy was just borrowed', async () => {
  const recs = await buildRecs(stubTx({ available: [2, 3, 4, 5, 6, 7, 8] }), 10, 1);
  assert.ok(!recs.map((r) => r.id).includes(1));
});
