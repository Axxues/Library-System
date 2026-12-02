// server/index.js — boot only. The Express app lives in app.js.
require('dotenv').config();
const app = require('./app');

app.listen(process.env.PORT || 4000, () => console.log('API on ' + (process.env.PORT || 4000)));
