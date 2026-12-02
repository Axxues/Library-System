'use strict';
// Admin-only visibility into the recommender. Read-only: training is driven by
// the request path and the six-hour tick, never by a browser. Nothing here
// starts Python, so the page is safe to poll.
const fs = require('node:fs');
const router = require('express').Router();
const auth = require('../middleware/auth');
const { requireRole } = require('../middleware/auth');
const { describeModel, loadModel, MODEL_PATH } = require('../ml/model');
const {
  status,
  evaluateTraining,
  evaluateTrainingDefaults,
  trainerAvailability,
  loadTrainingStats,
  artifactTrainedAt,
} = require('../ml/training');

router.use(auth, requireRole('admin'));

// loadModel deliberately rejects a synthetic artifact, which is right for serving
// but hides *why* the API is on the baseline. Read the file as-is so the page can
// say "synthetic demo model, ignored" instead of "no model".
function artifactFile() {
  try {
    const stat = fs.statSync(MODEL_PATH);
    const raw = JSON.parse(fs.readFileSync(MODEL_PATH, 'utf8'));
    return {
      present: true,
      synthetic: raw.synthetic === true,
      trainedAt: raw.trainedAt || null,
      factors: raw.factors ?? null,
      users: Array.isArray(raw.userIds) ? raw.userIds.length : 0,
      items: Array.isArray(raw.itemIds) ? raw.itemIds.length : 0,
      bytes: stat.size,
      modifiedAt: stat.mtime.toISOString(),
    };
  } catch {
    return { present: false };
  }
}

router.get('/status', async (req, res) => {
  try {
    const artifact = artifactFile();
    const served = describeModel(loadModel(MODEL_PATH, { warn: false }));
    const trainedAt = artifactTrainedAt();
    const stats = await loadTrainingStats();
    const training = status();
    const decision = evaluateTraining({
      ...evaluateTrainingDefaults,
      ...stats,
      trainedAt,
      lastAttemptAt: training.lastAttemptAt,
      now: Date.now(),
    });
    const trainer = trainerAvailability();
    const { cooldownMs } = evaluateTrainingDefaults;

    res.json({
      autoTrain: process.env.ML_AUTO_TRAIN !== '0',
      serving: served.loaded ? 'model' : 'baseline',
      model: { ...served, trainedAt: Number.isFinite(trainedAt) ? new Date(trainedAt).toISOString() : null },
      artifact,
      data: stats,
      decision,
      training,
      trainer,
      thresholds: evaluateTrainingDefaults,
      cooldownEndsAt: training.lastAttemptAt ? new Date(training.lastAttemptAt + cooldownMs).toISOString() : null,
    });
  } catch (e) {
    if (e && (e.code === 'ER_POOL_QUEUE_LIMIT' || /queue limit/i.test(String(e.message || '')))) {
      return res.status(503).json({ error: 'server busy, try again' });
    }
    console.error('ml status failed:', e);
    res.status(500).json({ error: 'could not read training status' });
  }
});

module.exports = router;
