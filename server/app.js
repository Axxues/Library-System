const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' })); // covers send ~150KB base64 bodies

app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/catalog', require('./routes/catalog.routes'));
app.use('/api/copies', require('./routes/copies.routes'));
app.use('/api/patrons', require('./routes/patrons.routes'));
app.use('/api/patrons', require('./routes/recommendations.routes'));
app.use('/api/loans', require('./routes/loans.routes'));
app.use('/api/stats', require('./routes/stats.routes'));
app.use('/api/qr', require('./routes/qr.routes'));
app.use('/api/circulation', require('./routes/circulation.routes'));
app.use('/api/settings', require('./routes/settings.routes'));
app.use('/api/profile', require('./routes/profile.routes'));

app.use((req, res) => res.status(404).json({ error: 'not found' }));

// Last line of defence: never let Express's HTML error page (and its stack
// trace) reach a client, even when a handler throws before its own catch.
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err && err.type === 'entity.parse.failed') return res.status(400).json({ error: 'invalid JSON body' });
  if (err && err.type === 'entity.too.large') return res.status(413).json({ error: 'request body too large' });
  // Malformed percent-escapes in a URL parameter and similar client faults carry a 4xx status.
  if (err && Number.isInteger(err.status) && err.status >= 400 && err.status < 500) return res.status(err.status).json({ error: 'bad request' });
  if (err && (err.code === 'ER_POOL_QUEUE_LIMIT' || /queue limit/i.test(String(err.message || '')))) {
    return res.status(503).json({ error: 'server busy, try again' });
  }
  console.error('unhandled request error:', err);
  res.status(500).json({ error: 'request failed' });
});

module.exports = app;
