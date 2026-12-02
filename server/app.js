const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const cors = require('cors');
const compression = require('compression');

const app = express();

// Behind a hosting platform's reverse proxy every request arrives from the
// proxy, so req.ip is the same for everybody. The login-failure throttle keys
// on req.ip, which would turn 8 bad passwords from anyone into a lockout for
// all staff. TRUST_PROXY names the hops to trust; unset keeps Express's own
// socket address, which is already correct on a direct LAN connection.
if (process.env.TRUST_PROXY) {
  const raw = process.env.TRUST_PROXY.trim();
  app.set('trust proxy', /^\d+$/.test(raw) ? Number(raw) : raw);
}

// CORS_ORIGIN is a comma-separated allowlist for a split deployment (client on
// one host, API on another). Unset keeps the permissive LAN behaviour.
const corsOrigin = String(process.env.CORS_ORIGIN || '').trim();
app.use(compression()); // JS bundle and JSON are text; gzip typically cuts them by ~70%
app.use(cors(corsOrigin ? { origin: corsOrigin.split(',').map((s) => s.trim()).filter(Boolean) } : {}));
app.use(express.json({ limit: '1mb' })); // covers send ~150KB base64 bodies

// Mounted before the rest so a keep-warm ping never queues behind other work.
app.use('/api/health', require('./routes/health.routes'));
app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/catalog', require('./routes/catalog.routes'));
app.use('/api/genres', require('./routes/genres.routes'));
app.use('/api/users', require('./routes/users.routes'));
app.use('/api/copies', require('./routes/copies.routes'));
app.use('/api/patrons', require('./routes/patrons.routes'));
app.use('/api/patrons', require('./routes/recommendations.routes'));
app.use('/api/loans', require('./routes/loans.routes'));
app.use('/api/stats', require('./routes/stats.routes'));
app.use('/api/notifications', require('./routes/notifications.routes'));
app.use('/api/qr', require('./routes/qr.routes'));
app.use('/api/circulation', require('./routes/circulation.routes'));
app.use('/api/settings', require('./routes/settings.routes'));
app.use('/api/profile', require('./routes/profile.routes'));
app.use('/api/ml', require('./routes/ml.routes'));

// Serve the built client from the same process (one origin, no CORS, one thing to start).
// Skipped when no build exists, so development with the Vite server is unchanged.
const CLIENT_DIST = process.env.CLIENT_DIST || path.join(__dirname, '..', 'client', 'dist');
const CLIENT_INDEX = path.join(CLIENT_DIST, 'index.html');
if (fs.existsSync(CLIENT_INDEX)) {
  // Vite fingerprints everything under /assets, so it can be cached for a year.
  app.use('/assets', express.static(path.join(CLIENT_DIST, 'assets'), { immutable: true, maxAge: '365d', fallthrough: false }));
  app.use(express.static(CLIENT_DIST, { index: false, maxAge: '1h' }));
  // Client-side routes (/lookup, /desk, ...) must survive a browser reload.
  app.get('/{*clientRoute}', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.set('Cache-Control', 'no-cache');
    res.sendFile(CLIENT_INDEX);
  });
}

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
