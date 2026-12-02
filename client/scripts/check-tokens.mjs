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
  ['index.css: --surface-subtle token', css.includes('--surface-subtle')],
  ['index.css: --line token', css.includes('--line')],
  ['index.css: --ink token', css.includes('--ink')],
  ['index.css: --accent token', css.includes('--accent')],
  ['index.css: --accent-ink token', css.includes('--accent-ink')],
  ['index.css: .dark theme block', css.includes('.dark')],
  ['index.css: @keyframes shimmer', css.includes('@keyframes shimmer')],
  ['index.css: prefers-reduced-motion', css.includes('prefers-reduced-motion')],
  ['tailwind.config.js: fontFamily display token', tailwindConfig.includes(`display: ['"Instrument Sans"'`)],

  // Shell rebuild (Task 3): Crisp Civic Modern tokens plus preserved navigation and kiosk behaviors.
  ['layouts: font-display (Instrument Sans wordmark)', layouts.includes('font-display')],
  ['layouts: bg-canvas (mineral stone canvas)', layouts.includes('bg-canvas')],
  ['layouts: NAV_SECTIONS (categorized navigation)', layouts.includes('NAV_SECTIONS')],
  ['layouts: matchMedia (responsive collapse)', layouts.includes('matchMedia')],
  ['layouts: onLogout (sign-out handler)', layouts.includes('onLogout')],
  ['layouts: kiosk unauthenticated handling (token / /lookup)', layouts.includes('token') && layouts.includes('/lookup')],

  // Login + Desk rebuild (Task 4): Crisp Civic typography plus preserved behaviors.
  ['pages/Login.jsx: totpRequired (2FA step preserved)', login.includes('totpRequired')],
  ['pages/Login.jsx: font-display (Instrument Sans heading)', login.includes('font-display')],
  ['pages/Desk.jsx: font-display (Instrument Sans heading)', desk.includes('font-display')],
  ['pages/Desk.jsx: loading state', desk.includes('loading')],
  ['pages/Desk.jsx: MetricCard (KPI strip preserved)', desk.includes('MetricCard')],
  ['pages/Desk.jsx: Skeleton (loading suites preserved)', desk.includes('Skeleton')],
];

// Scan + Loans rebuild (Task 5) & Catalog + book pages rebuild (Task 6): civic typography plus preserved behaviors.
for (const token of ['font-display', 'getUserMedia', 'jsQR', 'B-COPY', '/api/circulation']) {
  checks.push([`pages/Scan.jsx: ${token}`, scan.includes(token)]);
}
for (const token of ['font-display', 'catalog_view', 'Skeleton']) {
  checks.push([`pages/Catalog.jsx: ${token}`, catalog.includes(token)]);
}
for (const token of ['font-display', '/api/qr/']) {
  checks.push([`pages/BookDetail.jsx: ${token}`, bookDetail.includes(token)]);
  checks.push([`pages/AddBook.jsx: ${token}`, addBook.includes(token)]);
}

// Patrons + add-patron + loans rebuild: civic typography plus preserved behaviors.
for (const token of ['font-display', 'patrons_view']) {
  checks.push([`pages/Patrons.jsx: ${token}`, patrons.includes(token)]);
}
for (const token of ['font-display', '/api/qr/']) {
  checks.push([`pages/AddPatron.jsx: ${token}`, addPatron.includes(token)]);
}
for (const token of ['font-display', 'Overdue', 'check-in']) {
  checks.push([`pages/Loans.jsx: ${token}`, loans.includes(token)]);
}

// Lookup + profile + settings rebuild: civic typography plus preserved behaviors.
for (const token of ['font-display', 'recommendations', 'Skeleton']) {
  checks.push([`pages/Lookup.jsx: ${token}`, lookup.includes(token)]);
}
for (const token of ['font-display', '/api/profile']) {
  checks.push([`pages/Profile.jsx: ${token}`, profile.includes(token)]);
}
for (const token of ['font-display', 'totp']) {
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
