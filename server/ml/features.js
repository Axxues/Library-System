const fs = require('node:fs');
const { recommendWithModel, loadModel, MODEL_PATH } = require('./model');

// Cache the artifact but re-check its mtime, so a retrain or a manual
// `npm run ml:train` takes effect without restarting the API. A missing or
// corrupt artifact still yields null, and recommendWithModel uses the baseline.
function createModelCache({
  load = () => loadModel(),
  getMtime = () => {
    try { return fs.statSync(MODEL_PATH).mtimeMs; } catch { return 0; }
  },
} = {}) {
  let mtime = getMtime();
  let model = load();
  return function getModel() {
    const next = getMtime();
    if (next !== mtime) {
      mtime = next;
      model = load();
    }
    return model;
  };
}

const getModel = createModelCache();

async function buildRecs(tx, patronId, scannedBookId) {
  const [cat] = await tx.conn.query('SELECT id, author, genre, title FROM Books');
  const [histRows] = await tx.conn.query('SELECT DISTINCT b.id FROM Loans l JOIN BookCopies c ON c.id=l.copyId JOIN Books b ON b.id=c.bookId WHERE l.patronId=?', [patronId]);
  const hist = histRows.map((x) => x.id);
  const [co] = await tx.conn.query(`SELECT b2.id AS id, COUNT(*) AS n FROM Loans l1 JOIN Loans l2 ON l1.patronId=l2.patronId AND l1.id<>l2.id JOIN BookCopies c2 ON c2.id=l2.copyId JOIN Books b2 ON b2.id=c2.bookId JOIN BookCopies cs ON cs.id=l1.copyId WHERE l1.patronId<>? AND cs.bookId=? GROUP BY b2.id`, [patronId, scannedBookId]);
  const [pop] = await tx.conn.query('SELECT b.id AS id, COUNT(l.id) AS n FROM Books b LEFT JOIN BookCopies c ON c.bookId=b.id LEFT JOIN Loans l ON l.copyId=c.id GROUP BY b.id');
  const coMap = Object.fromEntries(co.map((x) => [x.id, x.n]));
  const popMap = Object.fromEntries(pop.map((x) => [x.id, x.n]));
  // Keep the co-borrow/popularity SQL above: recommendWithModel uses it for the
  // baseline fallback when the artifact is missing or has no vector for a patron.
  // Only titles with a copy on the shelf are worth putting on a receipt (thesis: top available titles).
  // The scanned title stays in the catalog passed to the ranker so its author/genre still shape the scores.
  const [avail] = await tx.conn.query('SELECT c.bookId, SUM(c.status=\'Available\') AS available FROM BookCopies c JOIN Books b ON b.id=c.bookId WHERE b.archivedAt IS NULL AND c.archivedAt IS NULL GROUP BY c.bookId');
  const availableIds = new Set(avail.filter((r) => Number(r.available) > 0).map((r) => r.bookId));
  const candidates = cat.filter((b) => availableIds.has(b.id) || b.id === scannedBookId);
  const ids = recommendWithModel({ patronId, scannedBookId, catalog: candidates, historyIds: hist, model: getModel(), k: 5, coBorrow: coMap, popularity: popMap });
  // Return the metadata the UI needs to label a recommendation. Without author
  // and genre the Lookup panel falls back to "Staff pick", which mislabels an
  // algorithmic result as a human-curated one.
  return ids.map((id) => {
    const book = cat.find((b) => b.id === id);
    return { id, title: book.title, author: book.author || null, genre: book.genre || null };
  });
}

module.exports = { buildRecs, createModelCache, getModel };
