// A book's genre is stored as a comma-separated list ("Fiction, Fantasy").
export function splitGenres(value) {
  if (Array.isArray(value)) return value.map((g) => String(g).trim()).filter(Boolean);
  return String(value ?? '')
    .split(',')
    .map((g) => g.trim())
    .filter(Boolean);
}

export function hasGenre(value, genre) {
  const needle = String(genre).trim().toLowerCase();
  return splitGenres(value).some((g) => g.toLowerCase() === needle);
}

export function uniqueGenres(values) {
  const seen = new Map();
  values.forEach((v) =>
    splitGenres(v).forEach((g) => {
      const key = g.toLowerCase();
      if (!seen.has(key)) seen.set(key, g);
    })
  );
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
}
