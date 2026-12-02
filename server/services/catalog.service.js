const { getTransaction, getPool } = require('../db');
const { splitGenres } = require('../ml/genres');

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
    // Keep the managed genre list in step with what books actually use, and store the
    // canonical spelling of each genre (the list's case-insensitive match wins).
    const canonical = [];
    for (const g of splitGenres(genre)) {
      await tx.conn.query('INSERT IGNORE INTO Genres (name) VALUES (?)', [g]);
      const [found] = await tx.conn.query('SELECT name FROM Genres WHERE name = ?', [g]);
      canonical.push(found[0]?.name || g);
    }
    genre = canonical.join(', ');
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

async function updateBook(id, { title, author, genre, classification, cover }) {
  const tx = await getTransaction();
  try {
    const canonical = [];
    for (const g of splitGenres(genre)) {
      await tx.conn.query('INSERT IGNORE INTO Genres (name) VALUES (?)', [g]);
      const [found] = await tx.conn.query('SELECT name FROM Genres WHERE name = ?', [g]);
      canonical.push(found[0]?.name || g);
    }
    const canonicalGenre = canonical.join(', ');
    const [r] = await tx.conn.query(
      'UPDATE Books SET title=?, author=?, genre=?, classification=?, cover=? WHERE id=?',
      [title, author, canonicalGenre, classification || null, cover || null, id]
    );
    const [rows] = await tx.conn.query('SELECT id, title, author, genre, classification, cover FROM Books WHERE id=?', [id]);
    await tx.commit();
    return r.affectedRows === 0 && !rows[0] ? null : rows[0];
  } catch (e) {
    try { await tx.rollback(); } catch {}
    throw e;
  } finally {
    tx.release();
  }
}

// "Deleting" a book archives it: the title leaves the catalog but its copies and loan history stay.
async function archiveBook(id) {
  const tx = await getTransaction();
  try {
    const [found] = await tx.conn.query('SELECT id, archivedAt FROM Books WHERE id=? FOR UPDATE', [id]);
    if (!found[0] || found[0].archivedAt) {
      await tx.rollback();
      return { notFound: true };
    }
    const [[{ n }]] = await tx.conn.query(
      'SELECT COUNT(*) AS n FROM Loans l JOIN BookCopies c ON c.id=l.copyId WHERE c.bookId=? AND l.returnAt IS NULL',
      [id]
    );
    if (Number(n) > 0) {
      await tx.rollback();
      return { onLoan: true };
    }
    await tx.conn.query('UPDATE Books SET archivedAt=NOW() WHERE id=?', [id]);
    await tx.commit();
    return { ok: true };
  } catch (e) {
    try { await tx.rollback(); } catch {}
    throw e;
  } finally {
    tx.release();
  }
}

async function unarchiveBook(id) {
  const pool = await getPool();
  const [r] = await pool.query('UPDATE Books SET archivedAt=NULL WHERE id=? AND archivedAt IS NOT NULL', [id]);
  return r.affectedRows === 1;
}

// Adds physical copies to an existing, live title using the same sequential B-COPY-### allocation.
async function addCopies(bookId, count) {
  const tx = await getTransaction();
  try {
    const [found] = await tx.conn.query('SELECT id FROM Books WHERE id=? AND archivedAt IS NULL FOR UPDATE', [bookId]);
    if (!found[0]) {
      await tx.rollback();
      return null;
    }
    const nextCode = async () => {
      const [rows] = await tx.conn.query("SELECT COALESCE(MAX(CAST(SUBSTRING(copyCode, 8, 10) AS UNSIGNED)),0) AS m FROM BookCopies WHERE copyCode LIKE 'B-COPY-%' FOR UPDATE");
      return Number(rows[0].m || 0) + 1;
    };
    const out = [];
    let next = await nextCode();
    for (let i = 0; i < count; i++) {
      let placed = false;
      for (let attempt = 0; attempt < 5 && !placed; attempt++) {
        const code = 'B-COPY-' + String(next).padStart(3, '0');
        try {
          await tx.conn.query('INSERT INTO BookCopies (copyCode, bookId) VALUES (?,?)', [code, bookId]);
          out.push({ copyCode: code, qrUrl: '/api/qr/' + code });
          next += 1;
          placed = true;
        } catch (e) {
          if (e.code !== 'ER_DUP_ENTRY' && e.errno !== 1062) throw e;
          next = await nextCode();
        }
      }
      if (!placed) throw new Error('copy code collision');
    }
    await tx.commit();
    return out;
  } catch (e) {
    try { await tx.rollback(); } catch {}
    throw e;
  } finally {
    tx.release();
  }
}

module.exports = { createBook, updateBook, archiveBook, unarchiveBook, addCopies };
