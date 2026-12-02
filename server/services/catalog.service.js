const { getTransaction } = require('../db');

// Allocates the book and its copies in one transaction. B-COPY- is 7 chars,
// so the numeric suffix starts at position 8. FOR UPDATE serialises concurrent
// allocators; a 1062 collision still retries.
async function createBook({ title, author, genre, classification, copies, cover }) {
  const tx = await getTransaction();
  const nextCode = async () => {
    const [rows] = await tx.conn.query("SELECT COALESCE(MAX(CAST(SUBSTRING(copyCode, 8, 10) AS UNSIGNED)),0) AS m FROM BookCopies WHERE copyCode LIKE 'B-COPY-%' FOR UPDATE");
    return Number(rows[0].m || 0) + 1;
  };
  const insertCopy = async (bookId, start) => {
    let next = start;
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = 'B-COPY-' + String(next).padStart(3, '0');
      try {
        await tx.conn.query('INSERT INTO BookCopies (copyCode, bookId) VALUES (?,?)', [code, bookId]);
        return { entry: { copyCode: code, qrUrl: '/api/qr/' + code }, next: next + 1 };
      } catch (e) {
        if (e.code !== 'ER_DUP_ENTRY' && e.errno !== 1062) throw e;
        next = await nextCode();
      }
    }
    throw new Error('copy code collision');
  };

  try {
    const [b] = await tx.conn.query('INSERT INTO Books (title, author, genre, classification, cover) VALUES (?,?,?,?,?)', [title, author, genre, classification || null, cover || null]);
    const bookId = b.insertId;
    let next = await nextCode();
    const out = [];
    for (let i = 0; i < copies; i++) {
      const allocated = await insertCopy(bookId, next);
      out.push(allocated.entry);
      next = allocated.next;
    }
    await tx.commit();
    return {
      book: { id: bookId, title, author, genre, classification: classification || null },
      copies: out,
    };
  } catch (e) {
    try { await tx.rollback(); } catch {}
    throw e;
  } finally {
    tx.release();
  }
}

module.exports = { createBook };
