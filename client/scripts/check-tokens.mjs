import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (relativePath) =>
  readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), 'utf8');

const css = read('../src/index.css');
const tailwindConfig = read('../tailwind.config.js');
const login = read('../src/pages/Login.jsx');
const desk = read('../src/pages/Desk.jsx');
const scan = read('../src/pages/Scan.jsx');
const catalog = read('../src/pages/Catalog.jsx');
const bookDetail = read('../src/pages/BookDetail.jsx');
const addBook = read('../src/pages/AddBook.jsx');
const patrons = read('../src/pages/Patrons.jsx');
const addPatron = read('../src/pages/AddPatron.jsx');
const loans = read('../src/pages/Loans.jsx');
const lookup = read('../src/pages/Lookup.jsx');
const profile = read('../src/pages/Profile.jsx');
const settings = read('../src/pages/Settings.jsx');

const layoutFiles = ['Layout.jsx', 'Navbar.jsx', 'Sidebar.jsx'];
const layouts = layoutFiles
  .map((name) => read(`../src/layouts/${name}`))
  .join('\n');

const checks = [
  ['index.css: --canvas token', css.includes('--canvas')],
  ['index.css: --surface token', css.includes('--surface')],
  ['index.css: --line token', css.includes('--line')],
  ['index.css: --ink token', css.includes('--ink')],
  ['index.css: --accent token', css.includes('--accent')],
  ['index.css: .dark theme block', css.includes('.dark')],
  ['index.css: @keyframes shimmer', css.includes('@keyframes shimmer')],
  ['index.css: prefers-reduced-motion', css.includes('prefers-reduced-motion')],
  ['tailwind.config.js: fontFamily serif token', tailwindConfig.includes('fontFamily: { serif:')],

  // Shell rebuild (Task 2): new tokens plus preserved navigation behaviors.
  ['layouts: font-serif (Fraunces wordmark)', layouts.includes('font-serif')],
  ['layouts: bg-canvas (warm canvas surface)', layouts.includes('bg-canvas')],
  ['layouts: NAV_SECTIONS (categorized navigation)', layouts.includes('NAV_SECTIONS')],
  ['layouts: matchMedia (responsive collapse)', layouts.includes('matchMedia')],
  ['layouts: onLogout (sign-out handler)', layouts.includes('onLogout')],

  // Login + Desk rebuild (Task 3): new civic typography plus preserved behaviors.
  ['pages/Login.jsx: totpRequired (2FA step preserved)', login.includes('totpRequired')],
  ['pages/Login.jsx: font-serif (Fraunces heading)', login.includes('font-serif')],
  ['pages/Desk.jsx: font-serif (Fraunces heading)', desk.includes('font-serif')],
  ['pages/Desk.jsx: loading state', desk.includes('loading')],
  ['pages/Desk.jsx: MetricCard (KPI strip preserved)', desk.includes('MetricCard')],
  ['pages/Desk.jsx: Skeleton (loading suites preserved)', desk.includes('Skeleton')],
];

// Scan + catalog + book pages rebuild (Task 4): civic typography plus preserved behaviors.
for (const token of ['font-serif', 'getUserMedia', 'jsQR', 'B-COPY', '/api/circulation']) {
  checks.push([`pages/Scan.jsx: ${token}`, scan.includes(token)]);
}
for (const token of ['font-serif', 'catalog_view', 'Skeleton']) {
  checks.push([`pages/Catalog.jsx: ${token}`, catalog.includes(token)]);
}
for (const token of ['font-serif', '/api/qr/']) {
  checks.push([`pages/BookDetail.jsx: ${token}`, bookDetail.includes(token)]);
  checks.push([`pages/AddBook.jsx: ${token}`, addBook.includes(token)]);
}

// Patrons + add-patron + loans rebuild (Task 5): civic typography plus preserved behaviors.
for (const token of ['font-serif', 'patrons_view']) {
  checks.push([`pages/Patrons.jsx: ${token}`, patrons.includes(token)]);
}
for (const token of ['font-serif', '/api/qr/']) {
  checks.push([`pages/AddPatron.jsx: ${token}`, addPatron.includes(token)]);
}
for (const token of ['font-serif', 'Overdue', 'check-in']) {
  checks.push([`pages/Loans.jsx: ${token}`, loans.includes(token)]);
}

// Lookup + profile + settings rebuild (Task 6): civic typography plus preserved behaviors.
for (const token of ['font-serif', 'recommendations', 'Skeleton']) {
  checks.push([`pages/Lookup.jsx: ${token}`, lookup.includes(token)]);
}
for (const token of ['font-serif', '/api/profile']) {
  checks.push([`pages/Profile.jsx: ${token}`, profile.includes(token)]);
}
for (const token of ['font-serif', 'totp']) {
  checks.push([`pages/Settings.jsx: ${token}`, settings.includes(token)]);
}

const failed = checks.filter(([, passed]) => !passed);
for (const [label, passed] of checks) {
  console.log(`${passed ? 'PASS' : 'FAIL'} ${label}`);
}

if (failed.length) {
  console.error(`\nToken checklist failed: ${failed.length}/${checks.length} checks missing.`);
  process.exit(1);
}

console.log(`\nToken checklist passed: ${checks.length}/${checks.length} checks.`);
