// server/index.js
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const QRCode = require('qrcode');
const { authenticator } = require('otplib');
const { getPool, getTransaction } = require('./db');
const { recommendWithModel, loadModel } = require('./ml-recommender');
// Read the artifact once at startup. Production never starts Python, and a
// missing/corrupt artifact yields null so recommendWithModel uses the baseline.
const model = loadModel();
// Only explicit application errors are safe to show. Unexpected error strings
// (SQL, driver or stack detail) are logged here and returned generically.
const PUBLIC_ERRORS = new Set([
  'unknown or inactive patron', 'unknown book copy', 'copy already borrowed',
  'no active loan for this pair', 'unknown patron', 'copy code collision',
]);
function publicError(e) {
  if (PUBLIC_ERRORS.has(e?.message)) return e.message;
  console.error('unexpected request error:', e);
  return 'request failed';
}
const app = express();
app.use(cors()); app.use(express.json({ limit: '1mb' })); // ponytail: covers send ~150KB base64 bodies; default 100KB would 413 them
const auth = (req, res, next) => {
  try { req.user = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), process.env.JWT_SECRET); next(); }
  catch { return res.status(401).json({ error: 'login required' }); }
};
app.post('/api/auth/login', async (req, res) => {
  const pool = await getPool();
  const [rows] = await pool.query('SELECT * FROM Users WHERE username=?', [req.body.username]);
  const u = rows[0];
  if (!u || !(await bcrypt.compare(req.body.password || '', u.hash))) return res.status(401).json({ error: 'bad credentials' });
  if (u.totpEnabled) return res.json({ totpRequired: true, userId: u.id });
  res.json({ token: jwt.sign({ id: u.id, role: u.role }, process.env.JWT_SECRET, { expiresIn: '8h' }), role: u.role });
});
app.get('/api/catalog', auth, async (req, res) => {
  const pool = await getPool();
  const [rows] = await pool.query('SELECT b.id, b.title, b.author, b.genre, b.cover, c.copyCode, c.status, c.`condition`, c.conditionNote FROM Books b LEFT JOIN BookCopies c ON c.bookId=b.id ORDER BY b.title');
  res.json(rows);
});
app.post('/api/catalog', auth, async (req, res) => {
  const { title, author, genre, classification, copies, cover } = req.body || {};
  if (!title || !author || !genre) return res.status(400).json({ error: 'title, author, genre required' });
  if (cover !== undefined && cover !== null && (typeof cover !== 'string' || !cover.startsWith('data:image/') || cover.length > 200000)) return res.status(400).json({ error: 'cover must be an image under ~150KB' });
  const n = Number(copies);
  if (!Number.isInteger(n) || n < 1 || n > 50) return res.status(400).json({ error: 'copies must be 1-50' });
  const tx = await getTransaction();
  // B-COPY- is 7 chars, so the numeric suffix starts at position 8.
  // FOR UPDATE serialises concurrent allocators; a 1062 collision still retries.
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
    for (let i = 0; i < n; i++) {
      const allocated = await insertCopy(bookId, next);
      out.push(allocated.entry);
      next = allocated.next;
    }
    await tx.commit();
    res.json({ book: { id: bookId, title, author, genre, classification: classification || null }, copies: out });
  } catch (e) { try { await tx.rollback(); } catch {} res.status(500).json({ error: 'could not allocate copy codes' }); }
  finally { tx.release(); }
});
app.patch('/api/copies/:code/condition', auth, async (req, res) => {
  const { condition, note } = req.body || {};
  if (condition !== 'Good' && condition !== 'Worn' && condition !== 'Damaged') return res.status(400).json({ error: 'condition must be Good, Worn, or Damaged' });
  const cleanNote = typeof note === 'string' && note.trim() ? note.trim() : null;
  if (cleanNote && cleanNote.length > 500) return res.status(400).json({ error: 'note must be 500 characters or less' });
  const pool = await getPool();
  // One conditional UPDATE replaces check-then-act: affectedRows counts changed
  // rows, so zero means unknown code or an exact no-op. Only that ambiguous
  // case needs a read to decide between 404 and a successful no-op response.
  const [r] = await pool.query(
    'UPDATE BookCopies SET `condition`=?, conditionNote=? WHERE copyCode=? AND (`condition` <> ? OR NOT (`conditionNote` <=> ?))',
    [condition, cleanNote, req.params.code, condition, cleanNote]
  );
  if (r.affectedRows === 0) {
    const [existing] = await pool.query('SELECT id FROM BookCopies WHERE copyCode=?', [req.params.code]);
    if (existing.length === 0) return res.status(404).json({ error: 'unknown copy code' });
  }
  res.json({ copyCode: req.params.code, condition, note: cleanNote });
});
app.get('/api/patrons', auth, async (req, res) => {
  const pool = await getPool();
  const [rows] = await pool.query('SELECT * FROM Patrons ORDER BY code');
  res.json(rows);
});
app.post('/api/patrons', auth, async (req, res) => {
  const b = req.body || {};
  const trim = (v) => String(v || '').trim() || null;
  const hasParts = !!(b.firstName || b.middleName || b.lastName);
  let name = String(b.name || '').trim();
  if (hasParts) {
    if (!String(b.firstName || '').trim() || !String(b.lastName || '').trim()) return res.status(400).json({ error: 'first and last name required' });
    name = [b.firstName, b.middleName, b.lastName].map((x) => String(x || '').trim()).filter(Boolean).join(' ');
  }
  if (!name) return res.status(400).json({ error: 'name required' });
  if (b.avatar && String(b.avatar).length > 50000) return res.status(400).json({ error: 'picture too large (50KB max)' });
  const tx = await getTransaction();
  const pad = (n) => 'P-' + String(n).padStart(4, '0');
  const cols = [trim(b.firstName), trim(b.middleName), trim(b.lastName), trim(b.email), trim(b.contact), trim(b.contact2), trim(b.addrStreet), trim(b.addrBarangay), trim(b.addrCity), trim(b.addrProvince), trim(b.addrPostal), b.avatar || null];
  // FOR UPDATE serialises concurrent registrations so MAX()+1 cannot be reused.
  const nextCode = async () => {
    const [rows] = await tx.conn.query("SELECT COALESCE(MAX(CAST(SUBSTRING(code, 3, 10) AS UNSIGNED)),0) AS m FROM Patrons WHERE code LIKE 'P-%' FOR UPDATE");
    return Number(rows[0].m || 0) + 1;
  };
  const insert = async (code) => {
    await tx.conn.query('INSERT INTO Patrons (code, name, firstName, middleName, lastName, email, contact, contact2, addrStreet, addrBarangay, addrCity, addrProvince, addrPostal, avatar) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)', [code, name, ...cols]);
    const [rows] = await tx.conn.query('SELECT * FROM Patrons WHERE code=?', [code]);
    return rows[0];
  };
  try {
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const patron = await insert(pad(await nextCode()));
        await tx.commit();
        return res.json(patron);
      } catch (e) {
        if (e.code !== 'ER_DUP_ENTRY' && e.errno !== 1062) throw e;
      }
    }
    throw new Error('patron code collision');
  } catch (e) { try { await tx.rollback(); } catch {} res.status(500).json({ error: 'could not register patron' }); }
  finally { tx.release(); }
});
app.put('/api/patrons/:code', auth, async (req, res) => {
  const b = req.body || {};
  const trim = (v) => String(v || '').trim() || null;
  const hasParts = !!(b.firstName || b.middleName || b.lastName);
  let name = String(b.name || '').trim();
  if (hasParts) {
    if (!String(b.firstName || '').trim() || !String(b.lastName || '').trim()) return res.status(400).json({ error: 'first and last name required' });
    name = [b.firstName, b.middleName, b.lastName].map((x) => String(x || '').trim()).filter(Boolean).join(' ');
  }
  if (!name) return res.status(400).json({ error: 'name required' });
  if (b.avatar && String(b.avatar).length > 50000) return res.status(400).json({ error: 'picture too large (50KB max)' });
  const pool = await getPool();
  const conn = await pool.getConnection();
  try {
    await conn.query('UPDATE Patrons SET name=?, firstName=?, middleName=?, lastName=?, email=?, contact=?, contact2=?, addrStreet=?, addrBarangay=?, addrCity=?, addrProvince=?, addrPostal=?, avatar=? WHERE code=?',
      [name, trim(b.firstName), trim(b.middleName), trim(b.lastName), trim(b.email), trim(b.contact), trim(b.contact2), trim(b.addrStreet), trim(b.addrBarangay), trim(b.addrCity), trim(b.addrProvince), trim(b.addrPostal), b.avatar || null, req.params.code]);
    const [rows] = await conn.query('SELECT * FROM Patrons WHERE code=?', [req.params.code]);
    if (!rows[0]) return res.status(404).json({ error: 'unknown patron' });
    res.json(rows[0]);
  } finally { conn.release(); }
});
app.get('/api/loans', auth, async (req, res) => {
  const pool = await getPool();
  const where = req.query.status === 'overdue' ? 'WHERE l.returnAt IS NULL AND l.dueAt < NOW()' : req.query.status === 'active' ? 'WHERE l.returnAt IS NULL' : '';
  const [rows] = await pool.query(`SELECT l.*, p.code AS patronCode, p.name AS patronName, c.copyCode, b.id AS bookId, b.title, b.genre FROM Loans l JOIN Patrons p ON p.id=l.patronId JOIN BookCopies c ON c.id=l.copyId JOIN Books b ON b.id=c.bookId ${where} ORDER BY l.checkoutAt DESC`);
  res.json(rows);
});
app.get('/api/qr/:code', async (req, res) => {
  res.type('image/png').send(await QRCode.toBuffer(req.params.code));
});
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
  const ids = recommendWithModel({ patronId, scannedBookId, catalog: cat, historyIds: hist, model, k: 5, coBorrow: coMap, popularity: popMap });
  return ids.map((id) => ({ id, title: cat.find((b) => b.id === id).title }));
}
app.post('/api/circulation', auth, async (req, res) => {
  const t0 = Date.now();
  const { patronCode, copyCode, action } = req.body;
  if (action !== 'checkout' && action !== 'return') return res.status(400).json({ error: 'unknown action' });

  const attemptCirculation = async () => {
    const tx = await getTransaction();
    try {
      const [pRows] = await tx.conn.query('SELECT * FROM Patrons WHERE code=?', [patronCode]);
      const p = pRows[0];
      if (!p || !p.active) throw new Error('unknown or inactive patron');

      // Lock the copy row before reading its status. A plain SELECT under
      // REPEATABLE READ let two checkouts both observe 'Available' and commit.
      const [cpRows] = await tx.conn.query(
        'SELECT id, copyCode, status, `condition`, bookId FROM BookCopies WHERE copyCode=? FOR UPDATE',
        [copyCode]
      );
      const cp = cpRows[0];
      if (!cp) throw new Error('unknown book copy');

      let loan;
      if (action === 'checkout') {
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
    } catch (e) { try { await tx.rollback(); } catch {} throw e; }
    finally { tx.release(); }
  };

  // Deadlocks are transient under contention; retry the whole transaction so
  // clients get a deterministic result instead of a generic 400.
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return res.json(await attemptCirculation());
    } catch (e) {
      const retryable = e.code === 'ER_LOCK_DEADLOCK' || e.code === 'ER_LOCK_WAIT_TIMEOUT';
      if (retryable && attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, 5 * attempt));
        continue;
      }
      return res.status(400).json({ error: publicError(e) });
    }
  }
});
app.get('/api/patrons/:code/recommendations', async (req, res) => {
  const tx = await getTransaction();
  try {
    const [pRows] = await tx.conn.query('SELECT * FROM Patrons WHERE code=?', [req.params.code]);
    const p = pRows[0];
    if (!p) throw new Error('unknown patron');
    const [lastRows] = await tx.conn.query('SELECT b.id AS bookId FROM Loans l JOIN BookCopies c ON c.id=l.copyId JOIN Books b ON b.id=c.bookId WHERE l.patronId=? ORDER BY l.checkoutAt DESC LIMIT 1', [p.id]);
    const last = lastRows[0];
    const recs = await buildRecs(tx, p.id, last ? last.bookId : null);
    const [loans] = await tx.conn.query('SELECT l.*, c.copyCode, b.title FROM Loans l JOIN BookCopies c ON c.id=l.copyId JOIN Books b ON b.id=c.bookId WHERE l.patronId=? AND l.returnAt IS NULL', [p.id]);
    await tx.commit();
    res.json({ patron: { code: p.code, name: p.name }, activeLoans: loans, recommendations: recs });
  } catch (e) { try { await tx.rollback(); } catch {} res.status(404).json({ error: publicError(e) }); }
  finally { tx.release(); }
});
const PROFILE_COLS = 'id, username, role, firstName, middleName, lastName, dob, email, phone, addrStreet, addrBarangay, addrCity, addrProvince, addrPostal, avatar, totpEnabled, accent';
app.post('/api/settings/password', auth, async (req, res) => {
  const { current, next } = req.body || {};
  if (!next || next.length < 6) return res.status(400).json({ error: 'new password min 6 chars' });
  const pool = await getPool();
  const [rows] = await pool.query('SELECT hash FROM Users WHERE id=?', [req.user.id]);
  const u = rows[0];
  if (!u || !(await bcrypt.compare(current || '', u.hash))) return res.status(400).json({ error: 'current password wrong' });
  const hash = await bcrypt.hash(next, 10);
  await pool.query('UPDATE Users SET hash=? WHERE id=?', [hash, req.user.id]);
  res.json({ ok: true });
});
app.post('/api/settings/accent', auth, async (req, res) => {
  const { accent } = req.body || {};
  if (accent !== null && accent !== undefined && !/^#[0-9a-fA-F]{6}$/.test(accent)) return res.status(400).json({ error: 'accent must be #rrggbb' });
  const pool = await getPool();
  await pool.query('UPDATE Users SET accent=? WHERE id=?', [accent || null, req.user.id]);
  res.json({ ok: true });
});
app.get('/api/profile', auth, async (req, res) => {
  const pool = await getPool();
  const [rows] = await pool.query(`SELECT ${PROFILE_COLS} FROM Users WHERE id=?`, [req.user.id]);
  res.json(rows[0] || {});
});
app.put('/api/profile', auth, async (req, res) => {
  const b = req.body || {};
  if (!b.firstName || !b.lastName) return res.status(400).json({ error: 'first and last name required' });
  if (b.avatar && b.avatar.length > 50000) return res.status(400).json({ error: 'picture too large (50KB max)' });
  const pool = await getPool();
  await pool.query('UPDATE Users SET firstName=?, middleName=?, lastName=?, dob=?, email=?, phone=?, addrStreet=?, addrBarangay=?, addrCity=?, addrProvince=?, addrPostal=?, avatar=? WHERE id=?',
    [b.firstName, b.middleName || null, b.lastName, b.dob || null, b.email || null, b.phone || null, b.addrStreet || null, b.addrBarangay || null, b.addrCity || null, b.addrProvince || null, b.addrPostal || null, b.avatar || null, req.user.id]);
  res.json({ ok: true });
});
app.post('/api/settings/totp/setup', auth, async (req, res) => {
  const secret = authenticator.generateSecret();
  const pool = await getPool();
  const [rows] = await pool.query('SELECT username FROM Users WHERE id=?', [req.user.id]);
  const u = rows[0];
  await pool.query('UPDATE Users SET totpSecret=? WHERE id=?', [secret, req.user.id]);
  const otpauth_url = authenticator.keyuri(u.username, 'StoTomasLibrary', secret);
  res.json({ secret, otpauth_url, qr: await QRCode.toDataURL(otpauth_url) });
});
app.post('/api/settings/totp/verify', auth, async (req, res) => {
  const pool = await getPool();
  const [rows] = await pool.query('SELECT totpSecret FROM Users WHERE id=?', [req.user.id]);
  const u = rows[0];
  if (!u || !u.totpSecret || !authenticator.check((req.body || {}).code || '', u.totpSecret)) return res.status(400).json({ error: 'bad code' });
  await pool.query('UPDATE Users SET totpEnabled=1 WHERE id=?', [req.user.id]);
  res.json({ ok: true });
});
app.post('/api/settings/totp/disable', auth, async (req, res) => {
  const pool = await getPool();
  const [rows] = await pool.query('SELECT hash FROM Users WHERE id=?', [req.user.id]);
  const u = rows[0];
  if (!u || !(await bcrypt.compare((req.body || {}).password || '', u.hash))) return res.status(400).json({ error: 'password wrong' });
  await pool.query('UPDATE Users SET totpEnabled=0, totpSecret=NULL WHERE id=?', [req.user.id]);
  res.json({ ok: true });
});
app.post('/api/auth/totp', async (req, res) => {
  const { userId, code } = req.body || {};
  const pool = await getPool();
  const [rows] = await pool.query('SELECT * FROM Users WHERE id=?', [userId]);
  const u = rows[0];
  if (!u || !u.totpEnabled || !authenticator.check(code || '', u.totpSecret || '')) return res.status(401).json({ error: 'bad code' });
  res.json({ token: jwt.sign({ id: u.id, role: u.role }, process.env.JWT_SECRET, { expiresIn: '8h' }), role: u.role });
});
app.listen(process.env.PORT || 4000, () => console.log('API on ' + (process.env.PORT || 4000)));
