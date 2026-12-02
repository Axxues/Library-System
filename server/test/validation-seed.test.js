// Deterministic seed generator for the validation database (pure; no DB needed).
const test = require('node:test');
const assert = require('node:assert');
const { generateDataset } = require('../scripts/validation/seed-data');
const { insertDataset } = require('../scripts/validation/seed');

const ds = generateDataset();

test('same seed gives identical output and a different seed differs', () => {
  assert.deepStrictEqual(generateDataset(), ds);
  assert.notDeepStrictEqual(generateDataset({ seed: 7 }).loans.slice(0, 20), ds.loans.slice(0, 20));
});

test('counts match the options (60 titles, 300 patrons, 5000 loans, 150+ copies)', () => {
  assert.strictEqual(ds.books.length, 60);
  assert.strictEqual(ds.patrons.length, 300);
  assert.strictEqual(ds.loans.length, 5000);
  assert.ok(ds.copies.length >= 150);
  assert.strictEqual(ds.patrons.filter((p) => p.lateJoiner).length, 40);
  assert.ok(ds.patrons[0].code.startsWith('P-') && ds.copies[0].copyCode.startsWith('B-COPY-'));
});

function overlaps(rows) {
  const sorted = [...rows].sort((a, b) => a.checkoutAt - b.checkoutAt);
  return sorted.some((r, i) => i > 0 && r.checkoutAt < sorted[i - 1].returnAt);
}

test('no two loans overlap on one copy and none overlap for one patron', () => {
  const byCopy = new Map();
  const byPatron = new Map();
  for (const l of ds.loans) {
    (byCopy.get(l.copyId) || byCopy.set(l.copyId, []).get(l.copyId)).push(l);
    (byPatron.get(l.patronId) || byPatron.set(l.patronId, []).get(l.patronId)).push(l);
    assert.ok(l.returnAt > l.checkoutAt && l.dueAt > l.checkoutAt);
  }
  for (const rows of byCopy.values()) assert.ok(!overlaps(rows));
  for (const rows of byPatron.values()) assert.ok(!overlaps(rows));
});

test('every loan references a real copy that belongs to the stated book', () => {
  const copyBook = new Map(ds.copies.map((c) => [c.id, c.bookId]));
  for (const l of ds.loans) assert.strictEqual(copyBook.get(l.copyId), l.bookId);
});

test('late joiners borrow only after the cutoff and each has at least one loan', () => {
  const late = ds.patrons.filter((p) => p.lateJoiner);
  for (const p of late) {
    const loans = ds.loans.filter((l) => l.patronId === p.id);
    assert.ok(loans.length >= 1);
    assert.ok(loans.every((l) => l.checkoutAt > ds.cutoff));
  }
});

test('returning patrons have history and favorite-genre signal that is strong but not trivial', () => {
  const regular = ds.patrons.filter((p) => !p.lateJoiner);
  const counts = new Map();
  let inFav = 0;
  let total = 0;
  const genreOf = new Map(ds.books.map((b) => [b.id, b.genre]));
  const favOf = new Map(regular.map((p) => [p.id, p.favoriteGenres]));
  for (const l of ds.loans) {
    counts.set(l.patronId, (counts.get(l.patronId) || 0) + 1);
    if (favOf.has(l.patronId)) {
      total += 1;
      if (favOf.get(l.patronId).includes(genreOf.get(l.bookId))) inFav += 1;
    }
  }
  assert.ok(regular.filter((p) => (counts.get(p.id) || 0) >= 3).length >= 200);
  const share = inFav / total;
  assert.ok(share > 0.6 && share < 0.9, `favorite-genre share ${share}`);
});

test('insertDataset refuses to write when the connected database is not the test database', async () => {
  const pool = { query: async () => [[{ db: 'LibraryDB' }]] };
  await assert.rejects(() => insertDataset(pool, ds), /test database/);
});
