const router = require('express').Router();
const { publicError } = require('../errors');
const { getPatronRecommendations } = require('../services/recommendations.service');

router.get('/:code/recommendations', async (req, res) => {
  try {
    res.json(await getPatronRecommendations(req.params.code));
  } catch (e) {
    res.status(404).json({ error: publicError(e) });
  }
});

module.exports = router;
