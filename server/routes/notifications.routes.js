const router = require('express').Router();
const auth = require('../middleware/auth');
const { getPool } = require('../db');
const { isPoolBusy } = require('../errors');

// Desk notifications, derived live from the database rather than stored as rows.
//
// There is no Notifications table on purpose: every item here is a statement about
// current data (how many copies are overdue, what moved most recently), so a stored
// copy would only be something else to keep in sync. Read state stays on the client,
// keyed by the stable ids below.
//
// Anything that is genuinely a judgement call — "needs your action" — is separated
// from the activity feed, because an overdue copy and a checkout that already
// happened deserve different weight on a busy desk.

const TONES = { checkout: 'accent', return: 'success' };
const VERBS = { checkout: 'checked out', return: 'returned' };

async function count(pool, sql, params = []) {
  const [rows] = await pool.query(sql, params);
  return Number(rows[0]?.n || 0);
}

router.get('/', auth, async (req, res) => {
  try {
    const pool = await getPool();

    const [overdue, dueToday, damaged, noTwoFactor] = await Promise.all([
      count(pool, 'SELECT COUNT(*) AS n FROM Loans WHERE returnAt IS NULL AND dueAt < NOW()'),
      count(pool, 'SELECT COUNT(*) AS n FROM Loans WHERE returnAt IS NULL AND dueAt >= CURDATE() AND dueAt < CURDATE() + INTERVAL 1 DAY'),
      count(pool, "SELECT COUNT(*) AS n FROM BookCopies WHERE archivedAt IS NULL AND `condition`='Damaged'"),
      req.user.role === 'admin'
        ? count(pool, 'SELECT COUNT(*) AS n FROM Users WHERE active=1 AND totpEnabled=0')
        : Promise.resolve(0),
    ]);

    const [[me]] = await pool.query('SELECT firstName, lastName, email, phone FROM Users WHERE id=?', [req.user.id]);
    const profileIncomplete = !me || !String(me.firstName || '').trim() || !String(me.lastName || '').trim() || (!me.email && !me.phone);

    const needsAction = [];
    if (overdue > 0) {
      needsAction.push({
        id: 'overdue',
        title: `${overdue} ${overdue === 1 ? 'copy is' : 'copies are'} overdue`,
        body: 'Past their due date and still out. Send a reminder before the end of the day.',
        label: 'Review overdue',
        to: '/loans?status=overdue',
        tone: 'destructive',
      });
    }
    if (dueToday > 0) {
      needsAction.push({
        id: 'due-today',
        title: `${dueToday} ${dueToday === 1 ? 'loan is' : 'loans are'} due today`,
        body: 'Prepare the return slips for today’s desk queue.',
        label: 'Open loans',
        to: '/loans',
        tone: 'warning',
      });
    }
    if (damaged > 0) {
      needsAction.push({
        id: 'damaged',
        title: `${damaged} ${damaged === 1 ? 'copy needs' : 'copies need'} repair`,
        body: 'Marked damaged at check-in. Keep them off the shelf until they are cleared.',
        label: 'View copies',
        to: '/catalog',
        tone: 'warning',
      });
    }
    if (noTwoFactor > 0) {
      needsAction.push({
        id: 'two-factor',
        title: `${noTwoFactor} ${noTwoFactor === 1 ? 'account has' : 'accounts have'} no two-factor`,
        body: 'Staff accounts without an authenticator app can be signed in with a password alone.',
        label: 'Open staff accounts',
        to: '/admin',
        tone: 'warning',
      });
    }
    if (profileIncomplete) {
      needsAction.push({
        id: 'profile',
        title: 'Complete your profile',
        body: 'Your name and a contact number keep the personnel record accurate.',
        label: 'Fill up profile',
        to: '/profile',
        tone: 'warning',
      });
    }

    // Activity feed: circulation only. Books and patrons have no createdAt column,
    // so "recently added" would really mean "highest id" — a book accessioned in
    // March would claim to be new. Better an honest empty feed than a fake one.
    const [logs] = await pool.query('SELECT id, action, detail, `at` FROM Logs ORDER BY id DESC LIMIT 8');

    const groups = [];

    const circulation = logs.map((l) => {
      const [patronCode, copyCode] = String(l.detail || '').split('/');
      return {
        id: `log-${l.id}`,
        title: `${patronCode || 'A patron'} ${VERBS[l.action] || l.action}`,
        body: copyCode || '',
        at: l.at,
        tone: TONES[l.action] || 'neutral',
      };
    });
    if (circulation.length) groups.push({ label: 'Circulation', items: circulation });

    res.set('Cache-Control', 'no-store');
    res.json({
      needsAction,
      groups,
      total: needsAction.length + groups.reduce((s, g) => s + g.items.length, 0),
    });
  } catch (e) {
    if (isPoolBusy(e)) return res.status(503).json({ error: 'server busy, try again' });
    res.status(500).json({ error: 'could not load notifications' });
  }
});

module.exports = router;
