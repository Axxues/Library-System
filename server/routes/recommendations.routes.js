const router = require('express').Router();
const { publicError, isPoolBusy } = require('../errors');
const { getPatronRecommendations } = require('../services/recommendations.service');
const { createRateLimiter } = require('../middleware/rate-limit');

// Public kiosk endpoint by design (patron code is the key). The limiter keeps
// sequential IDs from being enumerated at speed; it is not authentication.
const kioskLimiter = createRateLimiter({ windowMs: 60_000, max: 120, message: 'too many lookups' });

router.get('/:code/recommendations', kioskLimiter, async (req, res) => {
  try {
    res.json(await getPatronRecommendations(req.params.code));
  } catch (e) {
    if (e && e.message === 'unknown patron') return res.status(404).json({ error: 'unknown patron' });
    if (isPoolBusy(e)) return res.status(503).json({ error: 'server busy, try again' });
    res.status(500).json({ error: publicError(e) });
  }
});

module.exports = router;
