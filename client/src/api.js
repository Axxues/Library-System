// Development talks to the API on :4000; a production build is served by the API itself, so it
// uses the same origin. Set VITE_API_URL at build time to point somewhere else.
export const API_BASE = (import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? 'http://localhost:4000' : '')).replace(/\/$/, '');

// Shared fetch: token attach, 401 -> back to login, network failure -> Error('unreachable').
// ponytail: one helper instead of try/catch copied across pages.
export async function api(path, opts = {}) {
  const { redirectOn401 = true, ...fetchOpts } = opts;
  const token = localStorage.getItem('token');
  let res;
  try {
    res = await fetch(API_BASE + path, {
      ...fetchOpts,
      headers: { ...(fetchOpts.headers || {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    });
  } catch {
    throw new Error('unreachable');
  }
  if (res.status === 401) {
    localStorage.removeItem('token');
    localStorage.removeItem('staff');
    window.dispatchEvent(new Event('stlu-auth-changed'));
    if (redirectOn401) location.href = '/login';
    throw new Error('unauthorized');
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'request failed');
  return data;
}
