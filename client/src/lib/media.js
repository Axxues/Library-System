import { useEffect, useState } from 'react';
import { api } from '../api.js';

const norm = (t) => String(t || '').trim().toLowerCase();

// Loan and dashboard rows do not carry the heavy picture data. Pages that list them look the
// book cover and patron photo up here, from the catalog and patron directory (fetched once per page).
export function useMedia() {
  const [media, setMedia] = useState({ covers: new Map(), coverByTitle: new Map(), avatars: new Map() });

  useEffect(() => {
    let live = true;
    Promise.all([api('/api/catalog').catch(() => []), api('/api/patrons').catch(() => [])]).then(([cat, pats]) => {
      if (!live) return;
      const covers = new Map();
      const coverByTitle = new Map();
      (Array.isArray(cat) ? cat : []).forEach((r) => {
        if (!r.coverUrl) return;
        covers.set(r.id, r.coverUrl);
        coverByTitle.set(norm(r.title), r.coverUrl);
      });
      const avatars = new Map();
      (Array.isArray(pats) ? pats : []).forEach((p) => {
        if (p.avatarUrl) avatars.set(p.code, p.avatarUrl);
      });
      setMedia({ covers, coverByTitle, avatars });
    });
    return () => {
      live = false;
    };
  }, []);

  return {
    // Accepts a loan row ({ bookId, title }) or any { id, title } book-like object.
    coverFor: (row) =>
      (row && (media.covers.get(row.bookId ?? row.id) || media.coverByTitle.get(norm(row.title)))) || null,
    avatarFor: (code) => (code && media.avatars.get(code)) || null,
  };
}
