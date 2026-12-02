'use strict';
// Keeps the isolated test API running until killed (for browser sessions).
const { startTestApi } = require('./start-test-api');
startTestApi().then((api) => { console.log('test API ready'); setInterval(() => {}, 1 << 30); process.on('SIGINT', () => api.stop().then(() => process.exit(0))); })
  .catch((e) => { console.error(e); process.exit(1); });
