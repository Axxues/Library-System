'use strict';
// Deterministic synthetic dataset for the validation database. Synthetic by design:
// results computed from it verify the pipeline, they are not thesis results.
const DAY = 864e5;
const GENRES = ['Fiction', 'Filipiniana', 'Fantasy', 'Sci-Fi', 'Technology', 'History'];
const GENRE_CODE = { Fiction: 'FIC', Filipiniana: 'PH', Fantasy: 'FAN', 'Sci-Fi': 'SF', Technology: 'QA', History: 'HIS' };
const ADJ = ['Silent', 'Golden', 'Hidden', 'Last', 'Broken', 'Distant', 'Crimson', 'Forgotten', 'Rising', 'Quiet'];
const NOUN = ['River', 'Archive', 'Kingdom', 'Signal', 'Harvest', 'Compass', 'Orchard', 'Machine', 'Letters', 'Frontier'];
const FIRST = ['Ana', 'Jose', 'Maria', 'Carlos', 'Liza', 'Ramon', 'Elena', 'Miguel', 'Rosa', 'Andres', 'Luz', 'Pedro'];
const LAST = ['Santos', 'Reyes', 'Cruz', 'Bautista', 'Garcia', 'Mendoza', 'Torres', 'Flores', 'Ramos', 'Aquino', 'Castro', 'Rivera'];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generateDataset({
  seed = 20261202, books: nBooks = 60, patrons: nPatrons = 300, lateJoiners = 40,
  loans: nLoans = 5000, months = 12, now = Date.UTC(2026, 11, 2),
} = {}) {
  const rand = mulberry32(seed);
  const randInt = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
  const pick = (xs) => xs[Math.floor(rand() * xs.length)];

  const perGenre = Math.ceil(nBooks / GENRES.length);
  const authorNames = [];
  for (let i = 0; i < Math.ceil(nBooks / 2); i++) authorNames.push(`${FIRST[i % FIRST.length]} ${LAST[Math.floor(i / FIRST.length) % LAST.length]}${i >= FIRST.length * LAST.length ? ' ' + i : ''}`);

  const popRank = Array.from({ length: nBooks }, (_, i) => i).sort(() => rand() - 0.5);
  const books = [];
  const copies = [];
  for (let i = 0; i < nBooks; i++) {
    const genre = GENRES[Math.min(Math.floor(i / perGenre), GENRES.length - 1)];
    const id = 1001 + i;
    books.push({
      id, genre,
      title: `The ${ADJ[i % ADJ.length]} ${NOUN[Math.floor(i / ADJ.length) % NOUN.length]} ${i + 1}`,
      author: authorNames[Math.floor(i / 2)],
      classification: `${GENRE_CODE[genre]}-${100 + i}`,
      weight: 1 / Math.pow(popRank[i] + 1, 0.8),
    });
    const nCopies = i % 2 === 0 ? 3 : 2;
    for (let c = 0; c < nCopies; c++) {
      const copyId = 1001 + copies.length;
      copies.push({ id: copyId, copyCode: `B-COPY-${copyId}`, bookId: id });
    }
  }
  const copiesByBook = new Map();
  for (const c of copies) (copiesByBook.get(c.bookId) || copiesByBook.set(c.bookId, []).get(c.bookId)).push(c);
  const booksByGenre = new Map(GENRES.map((g) => [g, books.filter((b) => b.genre === g)]));

  const patrons = Array.from({ length: nPatrons }, (_, i) => {
    const id = 1001 + i;
    const lateJoiner = i >= nPatrons - lateJoiners;
    const favoriteGenres = [...new Set([pick(GENRES), ...(rand() < 0.5 ? [pick(GENRES)] : [])])];
    return { id, code: `P-${id}`, name: `${pick(FIRST)} ${pick(LAST)}`, lateJoiner, favoriteGenres };
  });

  // Allocate loan counts: late joiners 5-12 each, the rest share the remainder by weight.
  const counts = new Map();
  let lateTotal = 0;
  for (const p of patrons.filter((x) => x.lateJoiner)) { const n = randInt(5, 12); counts.set(p.id, n); lateTotal += n; }
  const regular = patrons.filter((p) => !p.lateJoiner);
  const w = regular.map(() => 0.5 + rand());
  const wSum = w.reduce((a, b) => a + b, 0);
  let remaining = nLoans - lateTotal;
  regular.forEach((p, i) => {
    const n = i === regular.length - 1 ? remaining : Math.min(remaining, Math.max(1, Math.round(((nLoans - lateTotal) * w[i]) / wSum)));
    counts.set(p.id, n);
    remaining -= n;
  });
  // Rounding can leave the last patron with a negative/zero remainder; rebalance.
  if (counts.get(regular[regular.length - 1].id) < 1) {
    let deficit = 1 - counts.get(regular[regular.length - 1].id);
    counts.set(regular[regular.length - 1].id, 1);
    for (const p of regular) { if (deficit <= 0) break; const give = Math.min(deficit, counts.get(p.id) - 1); counts.set(p.id, counts.get(p.id) - give); deficit -= give; }
  }

  const start = now - months * 30 * DAY;
  const end = now - DAY;
  const busy = new Map(); // copyId -> [{from, to}]
  const free = (copyId, from, to) => !(busy.get(copyId) || []).some((iv) => from < iv.to && to > iv.from);

  const loans = [];
  const placeFor = (p, winStart) => {
    const n = counts.get(p.id);
    const step = (end - winStart) / n;
    for (let i = 0; i < n; i++) {
      const stepDays = step / DAY;
      const maxDur = Math.max(1, Math.min(14, Math.floor(stepDays) - 1));
      let placed = null;
      for (let attempt = 0; attempt < 200 && !placed; attempt++) {
        const dur = randInt(1, maxDur);
        const slack = Math.max(0, step - dur * DAY - 0.5 * DAY);
        const from = winStart + i * step + rand() * slack + (p.lateJoiner ? 1000 : 0);
        const to = from + dur * DAY;
        // Widen to any genre if the favorites' copies are all busy in this slot.
        const genre = attempt < 30 && rand() < 0.75 ? pick(p.favoriteGenres) : pick(GENRES);
        const pool = booksByGenre.get(genre);
        let r = rand() * pool.reduce((s, b) => s + b.weight, 0);
        let book = pool[pool.length - 1];
        for (const b of pool) { r -= b.weight; if (r <= 0) { book = b; break; } }
        const copy = copiesByBook.get(book.id).find((c) => free(c.id, from, to));
        if (copy) placed = { from, to, book, copy };
      }
      if (!placed) continue;
      (busy.get(placed.copy.id) || busy.set(placed.copy.id, []).get(placed.copy.id)).push({ from: placed.from, to: placed.to });
      loans.push({
        patronId: p.id, copyId: placed.copy.id, bookId: placed.book.id,
        checkoutAt: new Date(placed.from), dueAt: new Date(placed.from + 7 * DAY), returnAt: new Date(placed.to),
      });
    }
  };
  // Regular patrons first; late joiners start only after the 80% mark of the whole
  // chronology, so a chronological 80/20 split leaves them with no training history.
  for (const p of patrons.filter((x) => !x.lateJoiner)) placeFor(p, start);
  loans.sort((a, b) => a.checkoutAt - b.checkoutAt);
  const anchor = loans[Math.min(loans.length - 1, Math.ceil(0.8 * nLoans))];
  const cutoff = new Date(anchor.checkoutAt.getTime() + 3600e3);
  for (const p of patrons.filter((x) => x.lateJoiner)) placeFor(p, cutoff.getTime());
  loans.sort((a, b) => a.checkoutAt - b.checkoutAt);
  loans.forEach((l, i) => { l.id = i + 1; });

  return {
    books: books.map(({ weight, ...b }) => b), copies, patrons, loans, cutoff,
  };
}

module.exports = { generateDataset, GENRES };
