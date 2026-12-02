// A book's genre is stored as a comma-separated list ("Fiction, Fantasy").
function splitGenres(value) {
  if (Array.isArray(value)) return value.map((g) => String(g).trim()).filter(Boolean);
  return String(value ?? '').split(',').map((g) => g.trim()).filter(Boolean);
}

// Normalizes a string or array into "A, B" (trimmed, de-duplicated case-insensitively).
function normalizeGenres(value) {
  const seen = new Set();
  const out = [];
  for (const g of splitGenres(value)) {
    const key = g.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(g);
  }
  return out.join(', ');
}

function sharesGenre(a, b) {
  if (a == null || b == null) return false;
  const left = new Set(splitGenres(a).map((g) => g.toLowerCase()));
  return splitGenres(b).some((g) => left.has(g.toLowerCase()));
}

module.exports = { splitGenres, normalizeGenres, sharesGenre };
