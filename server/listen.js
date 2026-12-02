'use strict';
const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');

function readTlsFile(name, file) {
  try {
    return fs.readFileSync(file);
  } catch (e) {
    throw new Error(`${name}: cannot read ${file} (${e.code || e.message})`);
  }
}

// HTTPS is opt-in: set TLS_CERT_FILE and TLS_KEY_FILE (PEM). Otherwise plain HTTP, as before.
function createAppServer(app, env = process.env) {
  const certFile = env.TLS_CERT_FILE;
  const keyFile = env.TLS_KEY_FILE;
  if (!certFile && !keyFile) return http.createServer(app);
  if (!certFile) throw new Error('TLS_KEY_FILE is set but TLS_CERT_FILE is missing');
  if (!keyFile) throw new Error('TLS_CERT_FILE is set but TLS_KEY_FILE is missing');
  return https.createServer({ cert: readTlsFile('TLS_CERT_FILE', certFile), key: readTlsFile('TLS_KEY_FILE', keyFile) }, app);
}

module.exports = { createAppServer };
