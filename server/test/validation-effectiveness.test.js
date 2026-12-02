// Offline effectiveness evaluation: split, co-borrow/popularity builders, rankers, cohorts.
const test = require('node:test');
const assert = require('node:assert');
const fx = require('../scripts/validation/effectiveness');
const { generateDataset } = require('../scripts/validation/seed-data');

const t = (n) => new Date(Date.UTC(2026, 0, 1 + n));

test('splitChronological cuts 10 loans 8/2 and keeps tie order', () => {
  const loans = Array.from({ length: 10 }, (_, i) => ({ id: i, checkoutAt: t(i < 5 ? 0 : i) }));
  const { train, test: held } = fx.splitChronological([...loans].reverse().sort((a, b) => a.id - b.id));
  assert.strictEqual(train.length, 8);
  assert.strictEqual(held.length, 2);
  assert.deepStrictEqual(train.slice(0, 5).map((l) => l.id), [0, 1, 2, 3, 4]);
  assert.deepStrictEqual(held.map((l) => l.id), [8, 9]);
});

test('buildPopularity counts loans per book', () => {
  const pop = fx.buildPopularity([{ bookId: 1 }, { bookId: 1 }, { bookId: 2 }]);
  assert.deepStrictEqual(pop, { 1: 2, 2: 1 });
});

test('buildCoBorrow mirrors the production SQL pair counting, including a double borrow', () => {
  const loans = [
    { patronId: 1, bookId: 1 }, { patronId: 1, bookId: 2 },
    { patronId: 2, bookId: 1 }, { patronId: 2, bookId: 1 }, { patronId: 2, bookId: 3 },
    { patronId: 3, bookId: 2 }, { patronId: 3, bookId: 3 },
    { patronId: 9, bookId: 1 }, { patronId: 9, bookId: 3 },
  ];
  assert.deepStrictEqual(fx.buildCoBorrow(loans, 1, 9), { 1: 2, 2: 1, 3: 2 });
});

test('relevantSets: thesis adds same-author/genre books, strict does not', () => {
  const catalog = [
    { id: 1, author: 'A', genre: 'X' }, { id: 2, author: 'B', genre: 'X' },
    { id: 3, author: 'C', genre: 'Y' }, { id: 4, author: 'A', genre: 'Z' },
  ];
  const { strict, thesis } = fx.relevantSets([3], [catalog[0]], catalog);
  assert.deepStrictEqual([...strict], [3]);
  assert.ok(thesis.has(2) && thesis.has(4) && thesis.has(3));
});

test('popularity ranker puts the most-borrowed unseen title first', () => {
  const catalog = [1, 2, 3, 4].map((id) => ({ id, author: 'a' + id, genre: 'g' }));
  const ids = fx.rankers.popularity({ catalog, historyIds: [1], popularity: { 1: 9, 2: 1, 3: 5, 4: 5 }, k: 10 });
  assert.deepStrictEqual(ids, [3, 4, 2]);
});

test('evaluateEffectiveness yields finite, bounded scores with cold-start sessions', async () => {
  const ds = generateDataset({ patrons: 60, loans: 800, lateJoiners: 10, books: 30 });
  const data = {
    patrons: ds.patrons.map((p) => ({ id: p.id, code: p.code })),
    books: ds.books.map(({ id, author, genre, title }) => ({ id, author, genre, title })),
    loans: ds.loans.map((l) => ({ patronId: l.patronId, bookId: l.bookId, checkoutAt: l.checkoutAt })),
  };
  const report = await fx.evaluateEffectiveness({ data, trainModel: async () => null });
  assert.ok(report.meta.sessions.coldStart >= 5, JSON.stringify(report.meta));
  assert.ok(report.meta.sessions.returning > 0);
  for (const cohort of ['all', 'returning', 'coldStart']) {
    for (const rule of ['strict', 'thesis']) {
      for (const ranker of ['deployed', 'trihybrid', 'popularity']) {
        const agg = report.results[cohort][rule][ranker];
        for (const metric of ['precision', 'recall', 'mrr']) {
          for (const k of [3, 5, 10]) {
            assert.ok(Number.isFinite(agg[metric][k]) && agg[metric][k] >= 0 && agg[metric][k] <= 1, `${cohort} ${rule} ${ranker} ${metric}@${k}`);
          }
        }
      }
    }
  }
  assert.ok(report.results.all.thesis.deployed.precision[5] >= report.results.all.strict.deployed.precision[5]);
});
