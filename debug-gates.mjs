import fs from 'node:fs';
let s = fs.readFileSync('client/src/pages/Patrons.jsx', 'utf8');
const checks = {
  importLine: s.includes("import { isAdmin } from '../lib/session.js';"),
  adminVar: /const admin = isAdmin\(\);/.test(s),
  actions: /actions=\{\s*admin \? \(/.test(s),
  cardGate: /\{admin && \(\s*<Button size="icon"/.test(s),
  tableGate: /\{admin && \(\s*<Button size="sm" variant="outline" onClick=\{\(\) => openEdit\(p\)\}>/.test(s),
};
console.log(JSON.stringify(checks, null, 2));
const i = s.indexOf('actions={');
console.log('ACTIONS:', JSON.stringify(s.slice(i, i + 260)));
const j = s.indexOf('{admin && (');
console.log('GATE1:', JSON.stringify(s.slice(j, j + 220)));