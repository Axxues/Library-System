// server/index.js - boot only. The Express app lives in app.js.
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const app = require('./app');
const { createAppServer } = require('./listen');
const { maybeRetrain } = require('./ml/training');
require('./ml/model').logModelHealth();

const port = process.env.PORT || 4000;
const server = createAppServer(app);
server.listen(port, () => {
  console.log(`API on ${port} (${process.env.TLS_CERT_FILE ? 'HTTPS' : 'HTTP'})`);
  // Catch up after downtime, then keep checking while the API is running.
  setTimeout(() => { maybeRetrain({ reason: 'startup' }).catch(() => {}); }, 15000).unref();
  setInterval(() => { maybeRetrain({ reason: 'scheduled' }).catch(() => {}); }, 6 * 60 * 60 * 1000).unref();
});
