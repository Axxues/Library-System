const { getTransaction } = require('../db');
const { buildRecs } = require('../ml/features');

async function getPatronRecommendations(code) {
  const tx = await getTransaction();
  try {
    const [pRows] = await tx.conn.query('SELECT * FROM Patrons WHERE code=?', [code]);
    const p = pRows[0];
    if (!p) throw new Error('unknown patron');
    const [lastRows] = await tx.conn.query('SELECT b.id AS bookId FROM Loans l JOIN BookCopies c ON c.id=l.copyId JOIN Books b ON b.id=c.bookId WHERE l.patronId=? ORDER BY l.checkoutAt DESC LIMIT 1', [p.id]);
    const last = lastRows[0];
    const recs = await buildRecs(tx, p.id, last ? last.bookId : null);
    const [loans] = await tx.conn.query('SELECT l.*, c.copyCode, b.title FROM Loans l JOIN BookCopies c ON c.id=l.copyId JOIN Books b ON b.id=c.bookId WHERE l.patronId=? AND l.returnAt IS NULL', [p.id]);
    await tx.commit();
    return { patron: { code: p.code, name: p.name }, activeLoans: loans, recommendations: recs };
  } catch (e) {
    try { await tx.rollback(); } catch {}
    throw e;
  } finally {
    tx.release();
  }
}

module.exports = { getPatronRecommendations };
