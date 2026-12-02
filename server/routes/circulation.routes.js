const router = require('express').Router();
const auth = require('../middleware/auth');
const { publicError } = require('../errors');
const { circulate } = require('../services/circulation.service');

router.post('/', auth, async (req, res) => {
  const { patronCode, copyCode, action } = req.body;
  if (action !== 'checkout' && action !== 'return') return res.status(400).json({ error: 'unknown action' });

  try {
    res.json(await circulate({ patronCode, copyCode, action }));
  } catch (e) {
    res.status(400).json({ error: publicError(e) });
  }
});

module.exports = router;
