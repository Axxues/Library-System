const router = require('express').Router();
const { getPool } = require('../db');

// Liveness probe for the hosting platform and for a keep-warm pinger.
// Deliberately does not touch the database: a cold free-tier instance must
// answer fast, and Render restarts a service whose health check times out.
router.get('/', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ ok: true, uptime: Math.round(process.uptime()) });
});

// Turn a driver error into something actionable without echoing the raw message.
// The raw message can contain the client IP and hostname; the failure *class* is
// what an operator needs. Each of these produces an identical "db: down" here, so
// without this the only clue is the platform log.
function diagnose(e) {
  const msg = String((e && e.message) || '');
  const code = (e && e.code) || 'ERROR';
  if (code === 'ER_BAD_DB_ERROR') return { code, hint: 'DB_NAME does not exist in that cluster — it must match what bootstrap-cloud.js created' };
  if (code === 'ER_ACCESS_DENIED_ERROR') return { code, hint: 'DB_USER or DB_PASSWORD is wrong' };
  if (/insecure transport/i.test(msg)) return { code, hint: 'TiDB refuses plaintext — set DB_SSL=required' };
  if (/user name prefix/i.test(msg)) return { code, hint: 'DB_USER is missing its <prefix>. (e.g. abcd1234.root)' };
  if (code === 'ETIMEDOUT' || code === 'ECONNREFUSED' || code === 'ENOTFOUND') return { code, hint: 'check DB_HOST and DB_PORT (4000 for TiDB, not 3306)' };
  if (code === 'ER_POOL_QUEUE_LIMIT') return { code, hint: 'pool exhausted — raise DB_POOL_SIZE' };
  return { code, hint: 'see the service log for the full message' };
}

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
    const { code, hint } = diagnose(e);
    console.error(`health: database unreachable: ${code} (${hint})`);
    res.status(503).json({ ok: false, db: 'down', uptime, code, hint });
  }
});

module.exports = router;
module.exports.diagnose = diagnose;
