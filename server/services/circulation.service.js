const { getTransaction } = require('../db');
const { buildRecs } = require('../ml/features');

// One policy file is shared by the API and the client (shared/policy.json).
// borrowLimitEnabled=false switches the per-patron limit off without losing the number.
const { borrowLimit: BORROW_LIMIT, borrowLimitEnabled: BORROW_LIMIT_ENABLED } = require('../../shared/policy.json');

async function circulate({ patronCode, copyCode, action }) {
  const t0 = Date.now();

  const attemptCirculation = async () => {
    const tx = await getTransaction();
    try {
      const [pRows] = await tx.conn.query('SELECT * FROM Patrons WHERE code=?', [patronCode]);
      const p = pRows[0];
      if (!p || !p.active) throw new Error('unknown or inactive patron');

      // Lock the copy row before reading its status. A plain SELECT under
      // REPEATABLE READ let two checkouts both observe 'Available' and commit.
      const [cpRows] = await tx.conn.query(
        'SELECT id, copyCode, status, `condition`, bookId, archivedAt FROM BookCopies WHERE copyCode=? FOR UPDATE',
        [copyCode]
      );
      const cp = cpRows[0];
      if (!cp) throw new Error('unknown book copy');

      let loan;
      if (action === 'checkout') {
        const [bk] = await tx.conn.query('SELECT archivedAt FROM Books WHERE id=?', [cp.bookId]);
        if (bk[0] && bk[0].archivedAt) throw new Error('this book has been archived');
        if (cp.archivedAt) throw new Error('this copy has been archived');
        // Mirror the client's BORROW_LIMIT (Patrons.jsx). Lock the patron row so
        // concurrent checkouts of different copies cannot all read the same
        // pre-increment count and collectively exceed the limit.
        await tx.conn.query('SELECT id FROM Patrons WHERE id=? FOR UPDATE', [p.id]);
        // FOR UPDATE makes this a locking read. A plain COUNT here would use the
        // transaction's REPEATABLE READ snapshot (created by the patron SELECT)
        // and every concurrent checkout would see the same stale zero.
        if (BORROW_LIMIT_ENABLED) {
          const [active] = await tx.conn.query(
            'SELECT COUNT(*) AS n FROM Loans WHERE patronId=? AND returnAt IS NULL FOR UPDATE', [p.id]
          );
          if (Number(active[0].n) >= BORROW_LIMIT) throw new Error('borrowing limit reached');
        }
        if (cp.status !== 'Available') throw new Error('copy already borrowed');
        // Conditional flip is the second guard: any writer that changed the
        // row after our lock makes affectedRows 0 instead of double-lending.
        const [flipped] = await tx.conn.query(
          "UPDATE BookCopies SET status='Borrowed' WHERE id=? AND status='Available'", [cp.id]
        );
        if (flipped.affectedRows !== 1) throw new Error('copy already borrowed');
        const due = new Date(Date.now() + 7 * 864e5);
        const [r] = await tx.conn.query('INSERT INTO Loans (patronId, copyId, dueAt) VALUES (?,?,?)', [p.id, cp.id, due]);
        const [loans] = await tx.conn.query('SELECT * FROM Loans WHERE id=?', [r.insertId]);
        loan = loans[0];
      } else {
        // Same lock order as checkout (copy row, then patron row). Without the patron lock a return
        // and a checkout for the same patron take index-range locks on that patron's loans in
        // opposite order and deadlock under concurrency.
        await tx.conn.query('SELECT id FROM Patrons WHERE id=? FOR UPDATE', [p.id]);
        const [r] = await tx.conn.query(
          'SELECT * FROM Loans WHERE patronId=? AND copyId=? AND returnAt IS NULL ORDER BY checkoutAt DESC LIMIT 1 FOR UPDATE',
          [p.id, cp.id]
        );
        loan = r[0];
        if (!loan) throw new Error('no active loan for this pair');
        const [returned] = await tx.conn.query(
          'UPDATE Loans SET returnAt=NOW() WHERE id=? AND returnAt IS NULL', [loan.id]
        );
        if (returned.affectedRows !== 1) throw new Error('no active loan for this pair');
        await tx.conn.query("UPDATE BookCopies SET status='Available' WHERE id=?", [cp.id]);
        loan = { ...loan, returnAt: new Date() };
      }

      const recs = await buildRecs(tx, p.id, cp.bookId);
      const ms = Date.now() - t0;
      await tx.conn.query('INSERT INTO Logs (action, detail, ms) VALUES (?,?,?)', [action, `${patronCode}/${copyCode}`, ms]);
      await tx.commit();
      return { loan, recommendations: recs, ms, condition: cp.condition };
    } catch (e) {
      try { await tx.rollback(); } catch {}
      throw e;
    } finally {
      tx.release();
    }
  };

  // Deadlocks are transient under contention; retry the whole transaction so
  // clients get a deterministic result instead of a generic 400.
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      return await attemptCirculation();
    } catch (e) {
      const retryable = e.code === 'ER_LOCK_DEADLOCK' || e.code === 'ER_LOCK_WAIT_TIMEOUT';
      if (retryable && attempt < 5) {
        await new Promise((resolve) => setTimeout(resolve, 5 * attempt + Math.random() * 20));
        continue;
      }
      throw e;
    }
  }
}

module.exports = { circulate };
