// server/index.js - boot only. The Express app lives in app.js.
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const app = require('./app');
const { createAppServer } = require('./listen');
const { maybeRetrain, trainerAvailability } = require('./ml/training');
require('./ml/model').logModelHealth();

const port = process.env.PORT || 4000;
const server = createAppServer(app);
server.listen(port, () => {
  console.log(`API on ${port} (${process.env.TLS_CERT_FILE ? 'HTTPS' : 'HTTP'})`);

  // The in-process trainer needs a local Python with implicit/numpy/scipy and a
  // disk that survives a restart. A free hosting tier has neither, so it is
  // probed once and skipped rather than retried every six hours. There the
  // artifact is refreshed by the CI training workflow and redeployed instead.
  const trainer = trainerAvailability();
  if (!trainer.available) {
    console.log(`[ml] in-process retraining off (${trainer.reason}${trainer.detail ? ': ' + trainer.detail : ''}); serving the committed artifact.`);
    return;
  }
  // Catch up after downtime, then keep checking while the API is running.
  setTimeout(() => { maybeRetrain({ reason: 'startup' }).catch(() => {}); }, 15000).unref();
  setInterval(() => { maybeRetrain({ reason: 'scheduled' }).catch(() => {}); }, 6 * 60 * 60 * 1000).unref();
});
