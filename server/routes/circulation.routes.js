const router = require('express').Router();
const auth = require('../middleware/auth');
const { publicError } = require('../errors');
const { circulate } = require('../services/circulation.service');
const { maybeRetrain } = require('../ml/training');

function isPoolBusy(e) {
  return e && (e.code === 'ER_POOL_QUEUE_LIMIT' || /queue limit/i.test(String(e.message || '')));
}

router.post('/', auth, async (req, res) => {
  const { patronCode, copyCode, action } = req.body || {};
  if (action !== 'checkout' && action !== 'return') return res.status(400).json({ error: 'unknown action' });
  if (!patronCode || !copyCode) return res.status(400).json({ error: 'patronCode and copyCode required' });

  try {
    const result = await circulate({ patronCode, copyCode, action });
    res.json(result);
    // A completed return is a confirmed interaction; check in the background
    // after the response so scanning never waits for a training decision.
    if (action === 'return') {
      setImmediate(() => { maybeRetrain({ reason: 'return' }).catch(() => {}); });
    }
  } catch (e) {
    if (isPoolBusy(e)) return res.status(503).json({ error: 'server busy, try again' });
    res.status(400).json({ error: publicError(e) });
  }
});

module.exports = router;
