const router = require('express').Router();
const auth = require('../middleware/auth');
const { getPool, getTransaction } = require('../db');
const { sendDataUrlImage } = require('../media');

// The directory list leaves the photo out and gives a short, content-hashed URL instead.
const LIST_COLS = "id, code, name, contact, active, firstName, middleName, lastName, email, contact2, addrStreet, addrBarangay, addrCity, addrProvince, addrPostal, IF(avatar IS NULL, NULL, CONCAT('/api/patrons/', code, '/avatar?v=', CRC32(avatar))) AS avatarUrl";

router.get('/', auth, async (req, res) => {
  const pool = await getPool();
  const [rows] = await pool.query(`SELECT ${LIST_COLS} FROM Patrons ORDER BY code`);
  res.json(rows);
});

// One member with the full photo, for the edit form.
router.get('/:code', auth, async (req, res) => {
  const pool = await getPool();
  const [rows] = await pool.query('SELECT * FROM Patrons WHERE code=?', [req.params.code]);
  if (!rows[0]) return res.status(404).json({ error: 'unknown patron' });
  res.json(rows[0]);
});

router.get('/:code/avatar', auth, async (req, res) => {
  const pool = await getPool();
  const [rows] = await pool.query('SELECT avatar FROM Patrons WHERE code=?', [req.params.code]);
  if (!rows[0] || !rows[0].avatar) return res.status(404).json({ error: 'no photo' });
  sendDataUrlImage(res, rows[0].avatar, 'private, max-age=31536000, immutable');
});

router.post('/', auth, async (req, res) => {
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
  } catch (e) {
    try { await tx.rollback(); } catch {}
    res.status(500).json({ error: 'could not register patron' });
  } finally {
    tx.release();
  }
});

router.put('/:code', auth, async (req, res) => {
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
  } finally {
    conn.release();
  }
});

// Disable/enable a member. Nothing is deleted: loan history stays, and circulation already
// refuses inactive patrons. Disabling is blocked while the patron still has books out.
router.patch('/:code/active', auth, async (req, res) => {
  const { active } = req.body || {};
  if (typeof active !== 'boolean') return res.status(400).json({ error: 'active must be true or false' });
  const tx = await getTransaction();
  try {
    const [found] = await tx.conn.query('SELECT id FROM Patrons WHERE code=? FOR UPDATE', [req.params.code]);
    if (!found[0]) {
      await tx.rollback();
      return res.status(404).json({ error: 'unknown patron' });
    }
    if (!active) {
      const [open] = await tx.conn.query('SELECT COUNT(*) AS n FROM Loans WHERE patronId=? AND returnAt IS NULL', [found[0].id]);
      if (Number(open[0].n) > 0) {
        await tx.rollback();
        return res.status(409).json({ error: 'patron still has books on loan' });
      }
    }
    await tx.conn.query('UPDATE Patrons SET active=? WHERE id=?', [active ? 1 : 0, found[0].id]);
    const [rows] = await tx.conn.query('SELECT * FROM Patrons WHERE id=?', [found[0].id]);
    await tx.commit();
    res.json(rows[0]);
  } catch (e) {
    try { await tx.rollback(); } catch {}
    res.status(500).json({ error: 'could not update patron' });
  } finally {
    tx.release();
  }
});

module.exports = router;
