'use strict';
// Tiny fetch wrapper shared by the validation scripts. Never throws: a network
// failure or timeout is reported as status 0 so callers can classify it.
async function request(base, pathname, { method = 'GET', token, body, timeoutMs = 20000 } = {}) {
  const t0 = performance.now();
  try {
    const res = await fetch(base + pathname, {
      method,
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: 'Bearer ' + token } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await res.text();
    let parsed = null;
    try { parsed = JSON.parse(text); } catch { parsed = { raw: text.slice(0, 200) }; }
    return { status: res.status, body: parsed, headers: res.headers, ms: performance.now() - t0 };
  } catch (e) {
    return { status: 0, body: { error: String(e && e.message) }, headers: new Headers(), ms: performance.now() - t0 };
  }
}

async function login(base, username = 'admin', password = 'admin123') {
  const r = await request(base, '/api/auth/login', { method: 'POST', body: { username, password } });
  if (r.status !== 200 || !r.body.token) throw new Error(`login failed: ${r.status} ${JSON.stringify(r.body)}`);
  return r.body.token;
}

module.exports = { request, login };
