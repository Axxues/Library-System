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
]);

function publicError(e) {
  if (PUBLIC_ERRORS.has(e?.message)) return e.message;
  console.error('unexpected request error:', e);
  return 'request failed';
}

module.exports = { publicError };
