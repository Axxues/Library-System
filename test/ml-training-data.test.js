const test = require('node:test');
const assert = require('node:assert');
const { buildTrainingData } = require('../server/ml-training-data');
test('buildTrainingData maps raw rows to training json', () => {
  const out = buildTrainingData({
    books: [{ id: 1, title: 'Dune', author: 'Herbert', genre: 'Sci-Fi' }],
    patrons: [{ id: 7, code: 'P-0001' }],
    loans: [{ patronId: 7, copyId: 3, bookId: 1, checkoutAt: '2026-01-01' }],
  });
  assert.deepStrictEqual(out.patrons, [{ id: 7, code: 'P-0001' }]);
  assert.deepStrictEqual(out.books, [{ id: 1, title: 'Dune', author: 'Herbert', genre: 'Sci-Fi' }]);
  assert.strictEqual(out.loans[0].bookId, 1);
});
