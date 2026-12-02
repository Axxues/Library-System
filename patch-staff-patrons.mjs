import fs from 'node:fs';

const edit = (file, fn) => {
  const p = 'client/src/' + file;
  const before = fs.readFileSync(p, 'utf8');
  const after = fn(before);
  if (after === before) throw new Error('no change: ' + file);
  fs.writeFileSync(p, after, 'utf8');
  console.log('patched', file);
};

edit('pages/Patrons.jsx', (s) => {
  s = s.replace("import { isAdmin } from '../lib/session.js';\n", '');
  s = s.replace(/\n\s*const admin = isAdmin\(\);/, '');
  s = s.replace(/actions=\{\s*admin \? \(([\s\S]*?)\) : null\s*\}/, 'actions={$1}');
  s = s.replace(/\{admin && \(\s*(<Button[\s\S]*?<\/Button>)\s*\)\}/g, '$1');
  if (s.includes('isAdmin') || s.includes('admin &&')) throw new Error('leftover admin gate in Patrons');
  return s;
});

edit('pages/AddPatron.jsx', (s) => {
  s = s.replace("import { Navigate, useNavigate } from 'react-router-dom';", "import { useNavigate } from 'react-router-dom';");
  s = s.replace("import { isAdmin } from '../lib/session.js';\n", '');
  s = s.replace(/\n\s*if \(!isAdmin\(\)\) return <Navigate to="\/patrons" replace \/>;\n/, '\n');
  if (s.includes('isAdmin')) throw new Error('leftover admin gate in AddPatron');
  return s;
});

const rp = 'server/routes/patrons.routes.js';
let r = fs.readFileSync(rp, 'utf8');
r = r.replace("const { requireRole } = require('../middleware/auth');\n", '');
r = r.replace("router.post('/', auth, requireRole('admin'), async (req, res) => {", "router.post('/', auth, async (req, res) => {");
r = r.replace("router.put('/:code', auth, requireRole('admin'), async (req, res) => {", "router.put('/:code', auth, async (req, res) => {");
if (r.includes('requireRole')) throw new Error('leftover role gate in patrons routes');
fs.writeFileSync(rp, r, 'utf8');
console.log('patched patrons routes');

const tp = 'server/test/security.test.js';
let t = fs.readFileSync(tp, 'utf8');
t = t.replace("test('staff tokens cannot write catalog, patrons or conditions', async () => {", "test('staff tokens can register patrons but not write catalog or conditions', async () => {");
t = t.replace("  const patron = await fetch(BASE + '/api/patrons', { method: 'POST', headers: H, body: JSON.stringify({ name: 'Nope' }) });\n  assert.strictEqual(patron.status, 403);", "  const patron = await fetch(BASE + '/api/patrons', { method: 'POST', headers: H, body: JSON.stringify({ firstName: 'OnlyFirst' }) });\n  assert.strictEqual(patron.status, 400); // past the role gate, rejected by validation");
if (!t.includes('past the role gate')) throw new Error('security test anchor missed');
fs.writeFileSync(tp, t, 'utf8');
console.log('patched security test');