// Only explicit application errors are safe to show. Unexpected error strings
// (SQL, driver or stack detail) are logged and returned generically.
const PUBLIC_ERRORS = new Set([
  'unknown or inactive patron',
  'unknown book copy',
  'copy already borrowed',
  'no active loan for this pair',
  'unknown patron',
  'borrowing limit reached',
  'copy code collision',
  'this book has been archived',
  'this copy has been archived',
]);

function publicError(e) {
  if (PUBLIC_ERRORS.has(e?.message)) return e.message;
  console.error('unexpected request error:', e);
  return 'request failed';
}

// The pool's bounded queue (db.js queueLimit) rejects with ER_POOL_QUEUE_LIMIT when full.
// That is back-pressure: callers answer 503 so clients retry instead of failing hard.
function isPoolBusy(e) {
  return Boolean(e && (e.code === 'ER_POOL_QUEUE_LIMIT' || /queue limit/i.test(String(e.message || ''))));
}

module.exports = { publicError, isPoolBusy };
