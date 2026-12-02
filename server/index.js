// server/index.js — boot only. The Express app lives in app.js.
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const app = require('./app');
require('./ml/model').logModelHealth();

app.listen(process.env.PORT || 4000, () => console.log('API on ' + (process.env.PORT || 4000)));
