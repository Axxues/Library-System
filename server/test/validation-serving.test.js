// Pure part of the serving checks: recommendation shape validation.
const test = require('node:test');
const assert = require('node:assert');
const { checkRecommendationShape } = require('../scripts/validation/serving-check');

const ctx = { catalogIds: new Set([1, 2, 3, 4, 5, 6, 7]), historyIds: new Set([7]), scannedId: 6 };
const rec = (id) => ({ id, title: 'T' + id, author: 'A', genre: 'G' });

test('a clean list has no violations', () => {
  assert.deepStrictEqual(checkRecommendationShape([1, 2, 3].map(rec), ctx), []);
});

test('more than 5 items is a violation', () => {
  assert.match(checkRecommendationShape([1, 2, 3, 4, 5, 6].map(rec), { ...ctx, scannedId: undefined }).join(), /more than 5/);
});

test('duplicate ids are a violation', () => {
  assert.match(checkRecommendationShape([rec(1), rec(1)], ctx).join(), /duplicate/);
});

test('an id missing from the catalog is a violation', () => {
  assert.match(checkRecommendationShape([rec(99)], ctx).join(), /not in catalog/);
});

test('a recommendation already in the patron history is a violation', () => {
  assert.match(checkRecommendationShape([rec(7)], ctx).join(), /already in history/);
});

test('recommending the scanned book is a violation', () => {
  assert.match(checkRecommendationShape([rec(6)], ctx).join(), /scanned book/);
});

test('a recommendation without a title is a violation', () => {
  assert.match(checkRecommendationShape([{ id: 1 }], ctx).join(), /missing title/);
});
