// Optional HTTPS: enabled by TLS_CERT_FILE + TLS_KEY_FILE, plain HTTP otherwise.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const https = require('node:https');
const { execFileSync } = require('node:child_process');
const { createAppServer } = require('../listen');

const app = (req, res) => res.end('ok');
const opensslPath = ['C:\\Program Files\\Git\\usr\\bin\\openssl.exe', 'openssl'].find((p) => { try { execFileSync(p, ['version'], { stdio: 'ignore' }); return true; } catch { return false; } });

test('without TLS settings the server is plain HTTP', () => {
  const s = createAppServer(app, {});
  assert.ok(s instanceof http.Server && !(s instanceof https.Server));
});

test('TLS_CERT_FILE without TLS_KEY_FILE (or the reverse) is a clear startup error', () => {
  assert.throws(() => createAppServer(app, { TLS_CERT_FILE: 'a.pem' }), /TLS_KEY_FILE/);
  assert.throws(() => createAppServer(app, { TLS_KEY_FILE: 'b.pem' }), /TLS_CERT_FILE/);
});

test('unreadable certificate files fail with a message that names the file', () => {
  assert.throws(() => createAppServer(app, { TLS_CERT_FILE: 'C:\\nope\\cert.pem', TLS_KEY_FILE: 'C:\\nope\\key.pem' }), /cert\.pem/);
});

test('with a certificate the server speaks HTTPS', { skip: !opensslPath && 'openssl not available' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tls-'));
  const key = path.join(dir, 'key.pem');
  const cert = path.join(dir, 'cert.pem');
  execFileSync(opensslPath, ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '1', '-subj', '/CN=localhost'], { stdio: 'ignore' });
  const s = createAppServer(app, { TLS_CERT_FILE: cert, TLS_KEY_FILE: key });
  assert.ok(s instanceof https.Server);
  await new Promise((r) => s.listen(0, r));
  try {
    const body = await new Promise((resolve, reject) => {
      https.get({ host: '127.0.0.1', port: s.address().port, rejectUnauthorized: false }, (res) => { let d = ''; res.on('data', (c) => { d += c; }); res.on('end', () => resolve(d)); }).on('error', reject);
    });
    assert.strictEqual(body, 'ok');
  } finally { await new Promise((r) => s.close(r)); }
});
