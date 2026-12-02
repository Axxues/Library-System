// Read state for notifications. Kept on the client because the items themselves
// are derived from live data (server/routes/notifications.routes.js) and have no
// row to hang a "seen" flag on. Ids are stable, so a dismissal survives a reload.
const READ_KEY = 'notifications_read_v1';

export function readIds() {
  try {
    const ids = JSON.parse(localStorage.getItem(READ_KEY) || '[]');
    return new Set(Array.isArray(ids) ? ids : []);
  } catch {
    return new Set();
  }
}

export function markRead(ids) {
  try {
    const next = new Set([...readIds(), ...ids]);
    localStorage.setItem(READ_KEY, JSON.stringify([...next]));
    return next;
  } catch {
    // Storage can be unavailable in private windows; the badge simply stays.
    return readIds();
  }
}

/** All item ids in a payload, so "mark all read" covers both sections. */
export function allIds(payload) {
  const ids = (payload?.needsAction || []).map((n) => n.id);
  (payload?.groups || []).forEach((g) => g.items.forEach((i) => ids.push(i.id)));
  return ids;
}
