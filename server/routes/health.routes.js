const router = require('express').Router();
const { getPool } = require('../db');

// Liveness probe for the hosting platform and for a keep-warm pinger.
// Deliberately does not touch the database: a cold free-tier instance must
// answer fast, and Render restarts a service whose health check times out.
router.get('/', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ ok: true, uptime: Math.round(process.uptime()) });
});

// Readiness probe: also proves the database is reachable. Costs one round trip
// (and one request unit on a metered free tier), so it is a separate path that
// the platform health check does not hit.
router.get('/deep', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const uptime = Math.round(process.uptime());
  try {
    const pool = getPool();
    const [rows] = await pool.query('SELECT 1 AS ok');
    res.json({ ok: rows[0].ok === 1, db: 'up', uptime });
  } catch (e) {
    // 503 so an uptime monitor reports the outage instead of a green tick.
    console.error('health: database unreachable:', e.code || e.message);
    res.status(503).json({ ok: false, db: 'down', uptime });
  }
});

module.exports = router;
