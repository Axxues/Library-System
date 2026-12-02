// Small in-process limiters. The prototype runs one Express instance, so a Map
// is enough and avoids a Redis dependency. Every limiter is per-process only.

function createRateLimiter({ windowMs, max, keyFn = (req) => req.ip, message = 'too many requests' }) {
  const hits = new Map();
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) if (entry.resetAt <= now) hits.delete(key);
  }, windowMs);
  if (typeof timer.unref === 'function') timer.unref();

  return function rateLimit(req, res, next) {
    const key = keyFn(req);
    const now = Date.now();
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      res.set('Retry-After', String(Math.max(1, Math.ceil((entry.resetAt - now) / 1000))));
      return res.status(429).json({ error: message });
    }
    next();
  };
}

// Counts only failures, so legitimate traffic (and the test suite's repeated
// logins) never burns the budget. Keyed by IP + username to blunt one account
// without locking out everyone behind the same address.
function createFailureThrottle({ windowMs, max }) {
  const failures = new Map();
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of failures) if (entry.resetAt <= now) failures.delete(key);
  }, windowMs);
  if (typeof timer.unref === 'function') timer.unref();

  const keyOf = (req) => `${req.ip}:${String((req.body && req.body.username) || '').toLowerCase()}`;
  return {
    blocked(req) {
      const entry = failures.get(keyOf(req));
      if (!entry) return false;
      if (entry.resetAt <= Date.now()) { failures.delete(keyOf(req)); return false; }
      return entry.count >= max;
    },
    fail(req) {
      const key = keyOf(req);
      const now = Date.now();
      const entry = failures.get(key);
      if (!entry || entry.resetAt <= now) failures.set(key, { count: 1, resetAt: now + windowMs });
      else entry.count += 1;
    },
    succeed(req) { failures.delete(keyOf(req)); },
  };
}

module.exports = { createRateLimiter, createFailureThrottle };
