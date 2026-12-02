const daysAgo = (days) => {
  const d = new Date();
  d.setHours(8, 0, 0, 0);
  d.setDate(d.getDate() - days);
  return d.toISOString();
};

/**
 * Seeded notices for the desk. Static by design: announcements are written
 * for the prototype, not pulled from the server.
 */
export const NOTICES = [
  {
    id: 'maintenance-window',
    category: 'maintenance',
    title: 'Offline window — Saturday 18:00 to 20:00',
    body: 'The catalog and circulation API go down while the database is compacted. Log check-ins on the paper pad and key them in once service resumes.',
    date: daysAgo(0),
  },
  {
    id: 'returns-condition',
    category: 'policy',
    title: 'Returns now capture cover condition',
    body: 'At check-in, note tears, water damage, and missing inserts. Damaged copies go to the repair shelf before they are reshelved.',
    date: daysAgo(1),
  },
  {
    id: 'overdue-sweep',
    category: 'desk',
    title: 'Weekly overdue sweep',
    body: 'Run Loans → Overdue every Monday before opening, print reminder slips for anyone past due, and log the call attempt in the patron record.',
    date: daysAgo(2),
  },
  {
    id: 'staff-2fa',
    category: 'system',
    title: 'Two-factor authentication is required',
    body: 'Every staff account needs an authenticator app linked before the next shift. Enable it under Settings → Two-factor authentication.',
    date: daysAgo(4),
  },
  {
    id: 'barcode-reprint',
    category: 'system',
    title: 'Barcode labels reprinted for the A-2024 batch',
    body: 'Corrected label sheets for copies accessioned before October are at the workroom printer. Swap the old labels during the next shelf read.',
    date: daysAgo(6),
  },
];

const READ_KEY = 'notices_read_v1';

export function readNoticeIds() {
  try {
    const ids = JSON.parse(localStorage.getItem(READ_KEY) || '[]');
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}

export function markAllNoticesRead() {
  try {
    localStorage.setItem(READ_KEY, JSON.stringify(NOTICES.map((n) => n.id)));
  } catch {
    // Storage can be unavailable in private windows; the bell just stays unread.
  }
}