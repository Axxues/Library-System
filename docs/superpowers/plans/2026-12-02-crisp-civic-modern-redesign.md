# Crisp Civic Modern Frontend Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the Sto. Tomas Municipal Library frontend (`client/`) into a **Crisp Civic Modern** design system—daylight mineral-stone & civic-cobalt palette with WCAG-compliant midnight-slate dark mode, `Instrument Sans` + `IBM Plex Sans` + `JetBrains Mono` typography, architectural hairline shell, deduplicated shared UI primitives, and cohesive page layouts across all 12 routes while preserving 100% of backend API contracts and features.

**Architecture:** Establish CSS HSL tokens and typography in `index.html`, `tailwind.config.js`, and `index.css` first; build and upgrade shared primitives (`components/ui/*` including new `PageHeader`, `Panel`, `SpineCover`, and `Field`) second; rebuild the navigation shell (`Layout`, `Navbar`, `Sidebar`, `App`) with unauthenticated Kiosk mode for `/lookup` third; then migrate all 12 pages in cohesive domain pairs, verifying every task against `npm run check`, `npm run lint`, and `vite build`.

**Tech Stack:** React 19, Vite 8, Tailwind CSS 3.4, `class-variance-authority`, `lucide-react`, `react-router-dom` 7, `jsqr`, `qrcode.react`, `oxlint`, `node scripts/check-tokens.mjs`.

**Spec:** [2026-12-02-crisp-civic-modern-redesign-design.md](file:///d:/Kurbs/System/LibrarySystem-Prototype/docs/superpowers/specs/2026-12-02-crisp-civic-modern-redesign-design.md)

## Global Constraints

- Preserve all backend API calls, URL paths (`/login`, `/desk`, `/scan`, `/catalog`, `/catalog/new`, `/catalog/book/:id`, `/patrons`, `/patrons/new`, `/loans`, `/lookup`, `/profile`, `/settings`), and role-gating (`isAdmin()`).
- Do not add new npm runtime dependencies.
- Light mode default: `--canvas: 216 28% 96%` (`#F4F6F9`), `--surface: 0 0% 100%` (`#FFFFFF`), `--surface-subtle: 213 33% 95%` (`#EEF2F7`), `--line: 214 27% 89%` (`#DCE3EC`), `--ink: 222 47% 11%` (`#0F172A`), `--ink-muted: 215 19% 35%` (`#475569`), `--accent: 224 71% 40%` (`#1E40AF`), `--accent-ink: 224 71% 40%`, `--accent-soft: 221 100% 97%` (`#EFF4FF`), `--accent-foreground: 0 0% 100%`.
- Dark mode (`.dark`): `--canvas: 222 49% 8%` (`#0B1120`), `--surface: 221 39% 11%` (`#111827`), `--surface-subtle: 219 38% 15%` (`#182235`), `--line: 217 35% 21%` (`#223047`), `--ink: 210 40% 96%` (`#F1F5F9`), `--ink-muted: 215 20% 65%` (`#94A3B8`), `--accent: 221 83% 53%` (`#2563EB`), `--accent-ink: 213 94% 68%` (`#60A5FA`), `--accent-soft: 224 57% 21%` (`#172554`), `--accent-foreground: 0 0% 100%`.
- Semantic contrast in `.dark`: solid button/badge fills use `--accent`/`--destructive` (`#2563EB` / `#DC2626`) with white text (`>= 4.8:1`); text/icons on dark surfaces use `--accent-ink`, `--success-ink`, `--warning-ink`, `--destructive-ink`, `--info-ink`.
- Typography: `font-display` = `Instrument Sans`, `font-sans` = `IBM Plex Sans`, `font-mono` = `JetBrains Mono`. Sentence case for labels, section titles, and table headers (no uppercase eyebrow clutter above every heading, no `→` appended to buttons).
- Respect `prefers-reduced-motion: reduce`, keyboard `:focus-visible` rings, and responsive layout down to 375px mobile width.
- Every task leaves `npm run check`, `npm run lint` (zero errors), and `vite build` passing.

## Review Focus

- **Unauthenticated Public Kiosk (`/lookup`) with stale/absent token:** Opening `/lookup` directly without signing in must hide the staff sidebar, `Ctrl+K` quick-jump palette, and staff account dropdown, showing a Kiosk top bar with `Staff Sign In` (`/login`) and wordmark routing to `/lookup` instead of `/desk`.
- **Dark mode contrast on solid badges, buttons, and alert banners:** Primary/destructive buttons and status pills in `.dark` must maintain >= 4.5:1 contrast without bright pastel fills bleeding into white text.
- **Dual-QR camera lifecycle (`jsQR` + `getUserMedia`) on step switch or unmount:** Switching between Step 1, Step 2, Step 3, or navigating away while the camera stream is active must release media tracks cleanly without React ref-during-render warnings or leaked streams.
- **Admin vs. Staff role boundaries across Catalog and Patrons:** Non-admin staff accounts must remain blocked from `/catalog/new`, `/patrons/new`, condition editing, and patron registration/edit actions while still seeing clean read-only views.
- **Overflow & horizontal scroll on mobile viewports (`375px`):** Dense tables (`Loans`, `Catalog`, `Patrons`, `Desk` recent stream) and dialogs (`Member Card QR`, `Book QR`, `Loan Detail`) must scroll within their table/dialog containers without overflowing the outer viewport.

---

### Task 1: Design Token Layer, Typography & Guardrail Script

**Files:**
- Modify: `client/index.html:1-19`
- Modify: `client/tailwind.config.js:1-179`
- Modify: `client/src/index.css:1-563`
- Modify: `client/scripts/check-tokens.mjs:1-98`

**Interfaces:**
- Produces CSS custom properties: `--canvas`, `--surface`, `--surface-subtle`, `--line`, `--ink`, `--ink-muted`, `--accent`, `--accent-ink`, `--accent-soft`, `--accent-foreground`, `--success`, `--success-ink`, `--warning`, `--warning-ink`, `--destructive`, `--destructive-ink`, `--info`, `--info-ink`.
- Produces Tailwind font tokens: `font-display` (`Instrument Sans`), `font-sans` (`IBM Plex Sans`), `font-mono` (`JetBrains Mono`), and color classes `bg-canvas`, `bg-surface`, `bg-surface-subtle`, `border-line`, `text-ink`, `text-ink-muted`, `text-accent-ink`, `bg-accent`, `bg-accent-soft`.

- [ ] **Step 1: Update `client/scripts/check-tokens.mjs` for Crisp Civic Modern tokens**

Update `client/scripts/check-tokens.mjs` to assert:
- `index.css`: `--canvas`, `--surface`, `--surface-subtle`, `--line`, `--ink`, `--accent`, `--accent-ink`, `.dark`, `@keyframes shimmer`, `prefers-reduced-motion`.
- `tailwind.config.js`: `display: ['"Instrument Sans"'` (replacing `fontFamily: { serif:`).
- `layouts`: `font-display`, `bg-canvas`, `NAV_SECTIONS`, `matchMedia`, `onLogout`, and Kiosk unauthenticated handling (`token` / `/lookup`).
- All 12 pages: `font-display` (replacing `font-serif`) while preserving every functional check (`totpRequired`, `loading`, `MetricCard`, `Skeleton`, `getUserMedia`, `jsQR`, `B-COPY`, `/api/circulation`, `catalog_view`, `/api/qr/`, `patrons_view`, `Overdue`, `check-in`, `recommendations`, `/api/profile`, `totp`).

- [ ] **Step 2: Run `npm run check` in `client/` to confirm it fails on the old tokens**

Run: `cd D:\Kurbs\System\LibrarySystem-Prototype\client && npm run check`
Expected: FAIL on `--surface-subtle`, `--accent-ink`, `display:` token, and `font-display` assertions.

- [ ] **Step 3: Update `client/index.html`, `client/tailwind.config.js`, and `client/src/index.css`**

1. In `client/index.html`, replace the Google Fonts stylesheet link with `Instrument Sans` (500, 600, 700), `IBM Plex Sans` (400, 500, 600, 700), and `JetBrains Mono` (400, 500, 600).
2. In `client/tailwind.config.js`, add `"surface-subtle": "hsl(var(--surface-subtle))"`, `"ink-muted": "hsl(var(--ink-muted))"`, `"accent-ink": "hsl(var(--accent-ink))"`, semantic `*-ink` variants, `--radius: 0.625rem`, and `fontFamily: { display: ['"Instrument Sans"', 'system-ui', 'sans-serif'], sans: ['"IBM Plex Sans"', 'system-ui', '-apple-system', 'sans-serif'], mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'] }`.
3. In `client/src/index.css`, replace the `:root` and `.dark` token blocks with the exact Crisp Civic Modern light/dark HSL triplets from Global Constraints, update `.heading-1`..`.heading-4` to `@apply font-display font-semibold tracking-tight text-ink`, remove `.noise-overlay` and `.cover` legacy overrides where superseded, and keep `.glass`, `.animate-shimmer`, `.animate-laser-scan`, `.overlay-backdrop`, and `@media (prefers-reduced-motion: reduce)`.

- [ ] **Step 4: Run `npm run check` (expect partial pass on CSS/tailwind) and `vite build`**

Run: `cd D:\Kurbs\System\LibrarySystem-Prototype\client && npx vite build`
Expected: `vite build` succeeds cleanly (Exit 0); `check-tokens.mjs` passes all `index.css` and `tailwind.config.js` assertions while pages/layouts await Tasks 3–8.

- [ ] **Step 5: Commit token layer**

```bash
git add client/index.html client/tailwind.config.js client/src/index.css client/scripts/check-tokens.mjs
git commit -m "feat(ui): replace warm civic tokens with Crisp Civic Modern design system"
```

---

### Task 2: Shared UI Primitives & Deduplicated Library Components

**Files:**
- Create: `client/src/components/ui/page-header.jsx`
- Create: `client/src/components/ui/panel.jsx`
- Create: `client/src/components/ui/book-cover.jsx`
- Create: `client/src/components/ui/field.jsx`
- Modify: `client/src/components/ui/button.jsx`
- Modify: `client/src/components/ui/badge.jsx`
- Modify: `client/src/components/ui/card.jsx`
- Modify: `client/src/components/ui/dialog.jsx`
- Modify: `client/src/components/ui/input.jsx`
- Modify: `client/src/components/ui/table.jsx`
- Modify: `client/src/components/ui/metric-card.jsx`
- Modify: `client/src/components/ui/empty-state.jsx`
- Modify: `client/src/components/ui/skeleton.jsx`
- Modify: `client/src/cover.jsx`

**Interfaces:**
- `PageHeader({ title, description, context, backTo, backLabel, badge, actions, className })`
- `Panel({ className, padding = 'md', children })` and `PanelHeader({ icon, title, subtitle, action, className })`
- `SpineCover({ title, genre, src, size = 'md', className })` (sizes: `'sm' | 'md' | 'lg'`)
- `Field({ label, htmlFor, required, hint, error, children, className })`
- `MetricCard({ title, value, icon, iconColor, subtitle, progress, trend, variant = 'card' | 'strip', className, onClick })`
- Note: Keep `buttonVariants` in a clean export or keep existing signature so `Button` imports never break; resolve `oxlint` warnings in `cover.jsx` if practical or keep `hue`, `initials`, `Cover`, `fileToCoverDataUrl` exported cleanly.

- [ ] **Step 1: Create `page-header.jsx`, `panel.jsx`, `book-cover.jsx`, and `field.jsx`**

Implement each component with flat `1px border-line` surfaces, sentence-case typography (`font-display` for `PageHeader` `<h1>` and `PanelHeader` `<h2>`), `SpineCover` using refined civic-archive spine hues (`hsl(h 42% 28%)` / `hsl(h 65% 48%)` spine accent stripe, falling back to `Cover` when `src` is provided), and accessible `<label htmlFor>` linkage in `Field`.

- [ ] **Step 2: Upgrade existing `components/ui/*` primitives**

1. `button.jsx`: Crisp `rounded-lg`, `h-9`/`h-10` sizing, cobalt `default` (`bg-accent text-accent-foreground hover:bg-accent/90`), `outline` (`border-line bg-surface hover:bg-surface-subtle`), `soft` (`bg-accent-soft text-accent-ink`), `destructive`, `ghost`.
2. `badge.jsx`: Use `text-success-ink`, `text-warning-ink`, `text-destructive-ink`, `text-info-ink` on tinted `*/12` dark-safe backgrounds so dark mode text contrast passes WCAG AA.
3. `input.jsx`: `h-10 rounded-lg border-line bg-surface text-ink focus-visible:border-accent focus-visible:ring-accent/20`.
4. `table.jsx`: `TableHeader` uses `bg-surface-subtle/80`, `TableHead` uses `text-xs font-semibold text-ink-muted` (sentence case, no forced uppercase), `TableRow` uses crisp `hover:bg-accent-soft/45`.
5. `dialog.jsx`: `rounded-xl border-line bg-surface shadow-elevated`, keeping the existing focus trap & Escape handler intact.
6. `metric-card.jsx`: Add `variant="strip"` (flat padding cell with `hover:bg-surface-subtle/60` and no outer border/shadow, intended inside a `divide-y sm:divide-y-0 sm:divide-x divide-line` strip container) alongside `variant="card"`; use `text-accent-ink`, `text-success-ink`, `text-warning-ink`, `text-destructive-ink` for icon wells and trends.
7. `card.jsx`, `empty-state.jsx`, `skeleton.jsx`: Update borders/radii (`rounded-xl` for cards/empty-states, `bg-surface-subtle` for skeleton blocks).

- [ ] **Step 3: Verify build & lint on UI primitives**

Run: `cd D:\Kurbs\System\LibrarySystem-Prototype\client && npm run lint && npx vite build`
Expected: `oxlint` reports 0 errors and `vite build` succeeds.

- [ ] **Step 4: Commit shared UI primitives**

```bash
git add client/src/components/ui client/src/cover.jsx
git commit -m "feat(ui): build Crisp Civic Modern primitives and shared library components"
```

---

### Task 3: Architectural App Shell & Unauthenticated Kiosk Mode

**Files:**
- Modify: `client/src/App.jsx:1-50`
- Modify: `client/src/layouts/Layout.jsx:1-34`
- Modify: `client/src/layouts/Navbar.jsx:1-256`
- Modify: `client/src/layouts/Sidebar.jsx:1-222`

**Interfaces:**
- `Layout({ theme, setTheme, onLogout })` detects `const isAuthed = Boolean(localStorage.getItem('token'))`. When `!isAuthed` (unauthenticated `/lookup` kiosk), hides `Sidebar` and staff `Ctrl+K` / staff menu, passing `kioskMode={!isAuthed}` to `Navbar`.
- `Navbar({ sidebarOpen, setSidebarOpen, theme, setTheme, onLogout, kioskMode = false })`: when `kioskMode` is true, wordmark navigates to `/lookup`, hides `Ctrl+K` launcher and staff menu, and shows a `"Staff Sign In"` button to `/login`.

- [ ] **Step 1: Redesign `Sidebar.jsx`**

Implement a `w-64` (`lg:w-16` when collapsed) left navigation rail on `bg-surface border-r border-line`, removing heavy drop shadows. Render categorized `NAV_SECTIONS` in clean sentence case (`Circulation`, `Management`, `Public Kiosk`) with `bg-accent-soft text-accent-ink` active pill and left `3px` cobalt indicator bar, collapsed tooltip, and quiet staff footer card. Preserve `NAV_SECTIONS`, `NAV`, `matchMedia`, and mobile drawer behavior.

- [ ] **Step 2: Redesign `Navbar.jsx` and `Layout.jsx` + `App.jsx` Footer**

1. `Navbar.jsx`: `h-14` (`56px`) crisp `bg-surface/95 backdrop-blur-md border-b border-line`, `font-display` wordmark (`Sto. Tomas Library`), compact `Ctrl+K` quick-jump pill when `!kioskMode`, crisp theme toggle (`Sun`/`Moon`), and either staff account menu + sign-out dialog or `"Staff Sign In"` button when `kioskMode` is true.
2. `Layout.jsx`: Pass `kioskMode={!localStorage.getItem('token')}` to `Navbar`, render `Sidebar` only when `!kioskMode`, and tighten main workspace padding (`p-4 sm:p-6 lg:px-8 lg:py-7 max-w-[1440px]`).
3. `App.jsx`: Update `Footer` to a subtle single-line civic attribution.

- [ ] **Step 3: Verify shell checks, lint, and build**

Run: `cd D:\Kurbs\System\LibrarySystem-Prototype\client && npm run check; npm run lint && npx vite build`
Expected: All `layouts:` checks in `check-tokens.mjs` PASS; `oxlint` 0 errors; `vite build` succeeds.

- [ ] **Step 4: Commit shell redesign**

```bash
git add client/src/App.jsx client/src/layouts/Layout.jsx client/src/layouts/Navbar.jsx client/src/layouts/Sidebar.jsx
git commit -m "feat(shell): implement architectural civic app shell and public kiosk mode"
```

---

### Task 4: Staff Authentication (`/login`) & Desk Command Center (`/desk`)

**Files:**
- Modify: `client/src/pages/Login.jsx:1-373`
- Modify: `client/src/pages/Desk.jsx:1-679`

**Interfaces:**
- `Login({ theme, setTheme })` preserves `/api/auth/login`, `/api/auth/totp`, `totpRequired`, password visibility toggle, and redirect to `/desk`.
- `Desk()` preserves `api('/api/catalog')`, `api('/api/loans?status=active')`, `api('/api/loans?status=overdue')`, `api('/api/loans')`, 4 KPI drawers (`'catalog'`, `'active'`, `'overdue'`, `'volume'`), 8-month chart, quick-return action, `MetricCard`, and `Skeleton`.

- [ ] **Step 1: Redesign `Login.jsx`**

Build an asymmetric 2-column split (`lg:grid-cols-[1.1fr_0.9fr]`):
- Left masthead: Deep Civic Cobalt (`#0F295C` → `#172554`) architectural surface with subtle CSS hairline grid (`background-image: linear-gradient(...)`), Sto. Tomas seal (`BrandLogo`), station status indicator, `font-display` headline, 3 clean horizontal capability rows separated by hairlines (instead of 3 boxed cards), and RA 10173 privacy notice.
- Right panel: Clean `--canvas` with theme toggle and a single crisp `Panel` sign-in sheet (`max-w-md`), `Field` inputs, cobalt focus rings, and seamless TOTP 2FA verification step.

- [ ] **Step 2: Redesign `Desk.jsx`**

- Replace bespoke header with `PageHeader` (`title="Circulation desk"`, description, `"Catalog"` + `"Dual-QR Station"` actions).
- Render the 4 `MetricCard`s (`variant="strip"`) inside one framed `rounded-xl border border-line bg-surface divide-y sm:divide-y-0 sm:divide-x divide-line grid sm:grid-cols-2 lg:grid-cols-4` strip container so all 4 KPIs (`Catalog Titles`, `Active Borrowings`, `Overdue Attention`, `Circulation Volume`) share one unified ledger band while keeping their click-to-open slide-over drawers.
- Upgrade the 8-month bar chart (cobalt peak column, crisp slate columns, collection insights footer strip), Live Circulation Stream table (using shared `SpineCover`), Overdue Attention Queue (with 1-click `"Return"`), Most Borrowed Titles list, and slide-over KPI drawer.

- [ ] **Step 3: Verify Login & Desk token checks, lint, and build**

Run: `cd D:\Kurbs\System\LibrarySystem-Prototype\client && npm run check; npm run lint && npx vite build`
Expected: All `Login.jsx` and `Desk.jsx` token checks PASS; `oxlint` 0 errors; `vite build` succeeds.

- [ ] **Step 4: Commit Login and Desk**

```bash
git add client/src/pages/Login.jsx client/src/pages/Desk.jsx
git commit -m "feat(pages): redesign Login masthead and Desk KPI ledger"
```

---

### Task 5: Dual-QR Station (`/scan`) & Circulation Activity (`/loans`)

**Files:**
- Modify: `client/src/pages/Scan.jsx:1-694`
- Modify: `client/src/pages/Loans.jsx:1-439`

**Interfaces:**
- `Scan()` preserves `useCamera` (`getUserMedia`, `jsQR`), 3-step multi-book queue (`queue`, `addBook`, `removeBook`), `POST /api/circulation` (`B-COPY` support, `checkout`/`return`), post-transaction ML `recommendations`, and `SpineCover` imported from `components/ui/book-cover.jsx`. Also fix the existing `oxlint` warnings (`Date.now()` in render / `cam` ref dependency).
- `Loans()` preserves `TABS` (`All loans`, `Active`, `Overdue`, `Returned`), search, `check-in` action, Loan Detail `Dialog`, and shared `SpineCover` + `PageHeader` + `Panel`.

- [ ] **Step 1: Redesign `Scan.jsx`**

- Use `PageHeader` with live `"Station online"` pill and a clean segmented 3-step indicator (`1. Patron identity`, `2. Book copy barcodes`, `3. Authorize transaction`).
- Replace duplicated local `SpineCover` and `Panel` with imports from `components/ui/book-cover.jsx` and `components/ui/panel.jsx`.
- Upgrade the 2-column workbench: clean camera viewfinder frame with civic cobalt corner brackets and reduced-motion-aware scan line, streamlined patron search dropdown + barcode queue list, persistent right-hand Patron Card + Borrowing Meter + Shift Activity rail, and structured receipt view with ML recommendations.

- [ ] **Step 2: Redesign `Loans.jsx`**

- Use `PageHeader` + segmented filter pill tabs with live counts (`All loans`, `Active`, `Overdue`, `Returned`) + search input inside a unified toolbar.
- Render the full-width hairline ledger table (`SpineCover`, patron badge, checkout/due dates with `tabular-nums`, semantic status `Badge`, 1-click `"Check in"` button) and Loan Detail `Dialog`.

- [ ] **Step 3: Verify Scan & Loans token checks, lint, and build**

Run: `cd D:\Kurbs\System\LibrarySystem-Prototype\client && npm run check; npm run lint && npx vite build`
Expected: All `Scan.jsx` and `Loans.jsx` checks PASS; `oxlint` 0 errors; `vite build` succeeds.

- [ ] **Step 4: Commit Scan and Loans**

```bash
git add client/src/pages/Scan.jsx client/src/pages/Loans.jsx
git commit -m "feat(circulation): redesign Dual-QR Station and Loans ledger"
```

---

### Task 6: Catalog (`/catalog`), Book Detail (`/catalog/book/:id`) & Add Book (`/catalog/new`)

**Files:**
- Modify: `client/src/pages/Catalog.jsx:1-404`
- Modify: `client/src/pages/BookDetail.jsx:1-317`
- Modify: `client/src/pages/AddBook.jsx:1-401`

**Interfaces:**
- All three pages import shared `PageHeader`, `Panel`, `SpineCover`, `Field` and preserve `catalog_view` localStorage persistence, `isAdmin()` checks, `/api/qr/` printable labels, and `PATCH /api/copies/:code/condition`.

- [ ] **Step 1: Redesign `Catalog.jsx`**

- `PageHeader` with total titles/copies summary and Admin `"Add book"` button.
- Unified filter toolbar (search input, genre select/chips, Grid/Table toggle persisted to `catalog_view`).
- Clean book cards with `SpineCover`, `font-mono` call number, availability fraction + subtle bar, and structured Table view + `Skeleton` loading states.

- [ ] **Step 2: Redesign `BookDetail.jsx` & `AddBook.jsx`**

1. `BookDetail.jsx`: Clean breadcrumb back link, architectural summary `Panel` with `lg` `SpineCover`, bibliographic metadata grid, copy-inventory `Table` (`Copy code`, `Status`, `Condition`, `Borrower / Due`, `Actions`), condition editor `Dialog`, and printable `/api/qr/` label `Dialog`.
2. `AddBook.jsx`: 2-column intake layout (form fields + cover upload on left; live `SpineCover` catalog preview + copy count stepper on right; post-creation QR print sheet).

- [ ] **Step 3: Verify Catalog, BookDetail & AddBook token checks, lint, and build**

Run: `cd D:\Kurbs\System\LibrarySystem-Prototype\client && npm run check; npm run lint && npx vite build`
Expected: All `Catalog.jsx`, `BookDetail.jsx`, and `AddBook.jsx` checks PASS; `oxlint` 0 errors; `vite build` succeeds.

- [ ] **Step 4: Commit Catalog pages**

```bash
git add client/src/pages/Catalog.jsx client/src/pages/BookDetail.jsx client/src/pages/AddBook.jsx
git commit -m "feat(catalog): redesign Catalog, BookDetail, and AddBook pages"
```

---

### Task 7: Patrons Directory (`/patrons`) & Add Patron (`/patrons/new`)

**Files:**
- Modify: `client/src/pages/Patrons.jsx:1-641`
- Modify: `client/src/pages/AddPatron.jsx:1-250`

**Interfaces:**
- Both pages import shared `PageHeader`, `Panel`, `Field` and preserve `patrons_view` persistence, `isAdmin()` gating, `BorrowingMeter` against `shared/policy.json`, edit patron `Dialog`, and printable Municipal Library Member Card (`/api/qr/`).

- [ ] **Step 1: Redesign `Patrons.jsx`**

- `PageHeader` with active member count and Admin `"Register patron"` button.
- Unified search + Grid/Table toolbar (`patrons_view`), crisp member cards with cobalt/slate avatar tiles, `font-mono` patron code, `BorrowingMeter`, and clean action buttons.
- Redesign the Edit Patron `Dialog` (using `Field`) and Printable Member Card `Dialog` (crisp white civic ID card with Sto. Tomas seal header, member photo/initials, and `/api/qr/` code).

- [ ] **Step 2: Redesign `AddPatron.jsx`**

- 2-column registration workbench: sectioned intake form (Identity, Contact, Address, Photo upload) using `Field` on left; live Library Card preview on right; post-registration QR pass confirmation screen with Print & Register Another actions.

- [ ] **Step 3: Verify Patrons & AddPatron token checks, lint, and build**

Run: `cd D:\Kurbs\System\LibrarySystem-Prototype\client && npm run check; npm run lint && npx vite build`
Expected: All `Patrons.jsx` and `AddPatron.jsx` checks PASS; `oxlint` 0 errors; `vite build` succeeds.

- [ ] **Step 4: Commit Patron pages**

```bash
git add client/src/pages/Patrons.jsx client/src/pages/AddPatron.jsx
git commit -m "feat(patrons): redesign Patrons directory and AddPatron registration"
```

---

### Task 8: Public Book Lookup (`/lookup`), Profile (`/profile`) & Settings (`/settings`)

**Files:**
- Modify: `client/src/pages/Lookup.jsx:1-697`
- Modify: `client/src/pages/Profile.jsx:1-255`
- Modify: `client/src/pages/Settings.jsx:1-367`

**Interfaces:**
- `Lookup()` preserves Catalog Explorer + My Borrower Pass tabs, title grouping, genre/availability filters, `P-0001` lookup, and ML `recommendations` (`GET /api/patrons/:code/recommendations`), plus `SpineCover` and `Skeleton` loading states.
- `Profile()` and `Settings()` preserve `/api/profile`, avatar downscaling, `/api/settings/password`, and `totp` setup/verify/disable modal flows.

- [ ] **Step 1: Redesign `Lookup.jsx`**

- Clean kiosk hero header with segmented tab switch (`Catalog Explorer` | `My Borrower Pass`) and prominent search bar.
- Catalog Explorer: Crisp genre chips, availability filter, Grid/Table toggle, and clean book cards showing shelf call numbers (`font-mono`) and copies available.
- My Borrower Pass: Patron code lookup form, active loan cards with semantic due-date status pills, and ML `"Recommended for you"` book grid using `SpineCover`.

- [ ] **Step 2: Redesign `Profile.jsx` & `Settings.jsx`**

1. `Profile.jsx`: `PageHeader`, 2-column layout (Staff identity & avatar upload card on left; Personal & Address form using `Field` on right).
2. `Settings.jsx`: `PageHeader`, 2-column layout (Change Password form on left; Two-Factor Authentication status, QR enrollment step, and Disable 2FA confirmation `Dialog` on right).

- [ ] **Step 3: Verify full `npm run check`, `npm run lint`, and `npm run build`**

Run: `cd D:\Kurbs\System\LibrarySystem-Prototype\client && npm run lint && npm run build`
Expected: `check-tokens.mjs` reports 100% PASS across every file; `oxlint` 0 errors; `vite build` exits 0 cleanly.

- [ ] **Step 4: Commit Lookup, Profile, and Settings**

```bash
git add client/src/pages/Lookup.jsx client/src/pages/Profile.jsx client/src/pages/Settings.jsx
git commit -m "feat(pages): redesign Lookup kiosk, Profile, and Settings"
```

---

### Task 9: End-to-End Verification & Visual Browser Inspection

**Files:**
- Verify: `client/scripts/check-tokens.mjs`
- Verify: `DESIGN.md` (optional sync note if needed, or leave untouched if historical)

- [ ] **Step 1: Run full verification suite**

Run: `cd D:\Kurbs\System\LibrarySystem-Prototype\client && npm run check && npm run lint && npm run build`
Expected: All token checks PASS, 0 lint errors, production bundle builds with zero errors.

- [ ] **Step 2: Start dev server and visually inspect in browser**

Start `client` Vite dev server (and backend if available), then use the browser subagent to inspect `/login`, `/lookup` (unauthenticated kiosk mode), `/desk` (light & dark mode), `/scan`, `/catalog`, `/patrons`, `/loans` at desktop (`1440px`) and mobile (`375px`) viewports, checking for contrast, horizontal overflow, broken icons, and visual cohesion.

- [ ] **Step 3: Fix any visual polish issues found during inspection and re-run `npm run build`**

Run: `cd D:\Kurbs\System\LibrarySystem-Prototype\client && npm run build`
Expected: Clean final build after any polish adjustments.
