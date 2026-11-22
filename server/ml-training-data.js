// server/ml-training-data.js — pure projection of raw DB rows into the training JSON shape.
// No DB calls, no I/O: the caller supplies { books, patrons, loans } and gets back
// only the fields the offline trainer needs.
function buildTrainingData({ books = [], patrons = [], loans = [] } = {}) {
  return {
    patrons: patrons.map((p) => ({ id: p.id, code: p.code })),
    books: books.map((b) => ({ id: b.id, author: b.author, genre: b.genre, title: b.title })),
    loans: loans.map((l) => ({ patronId: l.patronId, bookId: l.bookId, checkoutAt: l.checkoutAt })),
  };
}

module.exports = { buildTrainingData };
