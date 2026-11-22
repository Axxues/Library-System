# Frontend Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the current mixed visual languages with one coherent warm civic-library design system across all 12 routes while preserving every workflow and API call.

**Architecture:** Rewrite the CSS token layer and the shadcn-style UI primitives first, then rebuild the shell, then each page group against that system. No backend or API changes; `client/src/api.js` stays the single fetch helper. Older design specs remain on disk as historical records only.

**Tech Stack:** React 19, Vite 8, React Router 7, Tailwind CSS 3.4, class-variance-authority, clsx/tailwind-merge, lucide-react, `npm run build`, `npm run lint` (oxlint).

**Spec:** `docs/superpowers/specs/2026-11-22-mysql-and-ml-recommender-design.md` (Phase 3)

## Global Constraints
- **Design direction (our call; user has not named a target):** warm civic library — paper `#F6F3EE` light canvas, ember `#15110C` dark canvas, ink `#1F2933` text, copper `#B45309` accent, Fraunces 600 for page titles and receipt masthead, Plus Jakarta Sans for UI/body, monospace for patron/copy codes. No gradients, no eyebrow-per-step, no `->` buttons, one serif moment per page.
- Preserve every existing workflow: dual-QR camera + manual entry, checkout/return receipt with recommendations, condition updates, QR labels and patron passes, view toggles persisted in localStorage, skeletons, modals with Escape/backdrop close, theme toggle.
- Do not change endpoint paths, payloads or response handling; `client/src/api.js` remains the only fetch wrapper.
- Build must pass with zero Vite errors and zero oxlint errors.
- Browser verification at 1440px desktop and 375px mobile, in both light and dark themes.
- Git commit steps require the user-approved `safe.directory` fix first; do not commit without approval.

## Review Focus
- Theme persistence: pre-paint script in `client/index.html` and `App.jsx` localStorage must survive the token rewrite — pinned in Task 1.
- Mobile navigation and collapsed sidebar tooltips — pinned in Task 2.
- Camera denial/permission fallback must stay inline, never `alert()` — pinned in Task 4.
- Modal accessibility (Escape, backdrop, focus) and printable QR label/pass layouts — pinned in Tasks 4 and 5.
- Recommendation sections on receipt and kiosk must still render `{id,title}` items — pinned in Tasks 4 and 6.

---

### Task 1: design tokens and UI primitives

**Files:**
- Rewrite: `client/src/index.css`
- Modify: `client/tailwind.config.js`
- Modify: `client/index.html`
- Modify: `client/src/components/ui/button.jsx`, `badge.jsx`, `card.jsx`, `input.jsx`, `dialog.jsx`, `table.jsx`, `empty-state.jsx`, `metric-card.jsx`, `skeleton.jsx`
- Modify: `client/src/lib/cn.js`

**Interfaces:**
- Produces: CSS variables `--canvas`, `--surface`, `--line`, `--ink`, `--accent` (light + `.dark`); Tailwind tokens `canvas`, `surface`, `line`, `ink`, `accent`, `serif`; existing component exports keep their names and props.

- [ ] **Step 1: Write the token checklist test**

Create `client/scripts/check-tokens.mjs` that reads `client/src/index.css` and asserts the strings `--canvas`, `--surface`, `--line`, `--ink`, `--accent`, `.dark`, `@keyframes shimmer`, and `prefers-reduced-motion` are present. Assert `client/tailwind.config.js` contains `fontFamily: { serif:`.

Run: `node client/scripts/check-tokens.mjs`
Expected: FAIL on the current file.

- [ ] **Step 2: Rewrite tokens**

Replace the blue Cellwego HSL variables with the warm civic palette from Global Constraints; keep `:root`/`.dark` structure, shimmer, reduced-motion, scrollbar and animation utilities. Update `tailwind.config.js` to expose the new tokens and Fraunces font. Keep the pre-paint theme script in `index.html` and the `dark` class contract in `App.jsx`.

- [ ] **Step 3: Restyle primitives**

Keep every exported component name and prop signature; replace utility classes with the new tokens. Preserve CVA variants on `button`/`badge`, `createPortal` + Escape behavior in `Dialog`, and the four `Skeleton` exports. Remove the duplicate `@keyframes shimmer` definitions.

- [ ] **Step 4: Verify**

Run: `node client/scripts/check-tokens.mjs && npm run build --prefix client && npm run lint --prefix client`
Expected: all PASS with zero errors.

- [ ] **Step 5: Commit**

```bash
git add client/src/index.css client/tailwind.config.js client/index.html client/src/components/ui client/src/lib/cn.js client/scripts/check-tokens.mjs
git commit -m "refactor: warm civic design tokens and primitives"
```

### Task 2: application shell

**Files:**
- Rewrite: `client/src/layouts/Layout.jsx`, `Navbar.jsx`, `Sidebar.jsx`

**Interfaces:**
- Consumes: `theme`/`setTheme` props from `App.jsx`, `onLogout`, exported `NAV`/`NAV_SECTIONS`.
- Produces: same `<Layout>` with `<Outlet/>`, same Cmd/Ctrl+K quick-jump, sidebar collapse and mobile drawer behavior.

- [ ] **Step 1: Write the failing structural check**

Extend `client/scripts/check-tokens.mjs` to assert the three layout files contain `font-serif`, `bg-canvas`, `NAV_SECTIONS`, `matchMedia`, and `onLogout` (new tokens plus signals that navigation, quick-jump, responsive collapse and logout survived the rewrite).

Run: `node client/scripts/check-tokens.mjs`
Expected: FAIL because `font-serif` / `bg-canvas` are not yet used in the layouts.

- [ ] **Step 2: Rebuild the shell**

Apply the warm palette and Fraunces wordmark; keep fixed navbar, categorized sidebar sections (Circulation / Management / Kiosk), collapse to 56px with tooltips, mobile drawer, staff dropdown with sign-out confirmation, theme toggle and quick-jump dialog. Use the new primitives only.

- [ ] **Step 3: Verify build and browser shell**

Run: `npm run build --prefix client && npm run lint --prefix client`
Then open `/desk` at 1440px and 375px in both themes: hamburger opens drawer, collapse works, Cmd/Ctrl+K filters NAV, theme persists after reload, sign-out returns to `/login`.
Expected: all behaviors work; no console errors.

- [ ] **Step 4: Commit**

```bash
git add client/src/layouts client/scripts/check-tokens.mjs
git commit -m "refactor: rebuild app shell in civic style"
```

### Task 3: login and desk dashboard

**Files:**
- Rewrite: `client/src/pages/Login.jsx`, `client/src/pages/Desk.jsx`

**Interfaces:**
- Consumes: `api()` from `client/src/api.js`, `/api/catalog`, `/api/loans`, `/api/patrons`, `/api/auth/login`, `/api/auth/totp`.
- Produces: unchanged login flow (token/staff in localStorage), unchanged metric/detail drawer behavior.

- [ ] **Step 1: Write the failing check**

Extend `client/scripts/check-tokens.mjs` to assert `Login.jsx` contains `totpRequired` and `font-serif`, and `Desk.jsx` contains `font-serif`, loading state, `MetricCard` and `Skeleton` usage.

- [ ] **Step 2: Rebuild login**

Split-view: branded civic hero left, elevated card right; keep demo-credential shortcut, TOTP step, theme toggle and error display. No new API calls.

- [ ] **Step 3: Rebuild desk**

Four KPI cards, 8-month throughput bars, live circulation stream, overdue queue with quick return, popular titles and metric detail drawer. Keep skeleton suites and `EmptyState` for zero data.

- [ ] **Step 4: Verify**

Run: `npm run build --prefix client && npm run lint --prefix client`
Browser: login → `/desk` renders metrics; dark mode toggle; mobile layout stacks; detail drawer opens/closes on Escape; overdue quick return calls the same endpoint.
Expected: PASS with no regressions.

- [ ] **Step 5: Commit**

```bash
git add client/src/pages/Login.jsx client/src/pages/Desk.jsx client/scripts/check-tokens.mjs
git commit -m "refactor: redesign login and desk"
```

### Task 4: scan, catalog, book detail and add book

**Files:**
- Rewrite: `client/src/pages/Scan.jsx`, `Catalog.jsx`, `BookDetail.jsx`, `AddBook.jsx`

**Interfaces:**
- Consumes: `jsqr` camera hook, `/api/circulation`, `/api/catalog`, `/api/copies/:code/condition`, `/api/qr/:code`.
- Produces: same 3-stage scan flow and receipt, same catalog grid/table toggle and condition modal.

- [ ] **Step 1: Write the failing check**

Extend `client/scripts/check-tokens.mjs` to assert `Scan.jsx` contains `font-serif`, `getUserMedia`, `jsQR`, `B-COPY` and `/api/circulation`; `Catalog.jsx` contains `font-serif`, `catalog_view` and `Skeleton`; `BookDetail.jsx` and `AddBook.jsx` contain `font-serif` and `/api/qr/`.

- [ ] **Step 2: Rebuild scan station**

One serif masthead, large camera viewfinder with corner brackets and laser sweep (respect reduced motion), dual slots for patron/book cards, manual entry fallback, inline error display, receipt with recommendation titles and print. Keep the shift activity log.

- [ ] **Step 3: Rebuild catalog and book pages**

Civic card grid + dense table, genre/color spine fallbacks, availability pills, condition dialog with Good/Worn/Damaged, QR label dialog, and Add Book form with cover upload and labeled-copy success view.

- [ ] **Step 4: Verify**

Run: `npm run build --prefix client && npm run lint --prefix client`
Browser: scan with manual codes through checkout and return; cancel camera permission and confirm inline hint; toggle grid/table and reload to confirm persistence; change a copy condition; open/close QR modal via Escape and backdrop.
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add client/src/pages/Scan.jsx client/src/pages/Catalog.jsx client/src/pages/BookDetail.jsx client/src/pages/AddBook.jsx client/scripts/check-tokens.mjs
git commit -m "refactor: redesign scan and catalog pages"
```

### Task 5: patrons, add patron and loans

**Files:**
- Rewrite: `client/src/pages/Patrons.jsx`, `AddPatron.jsx`, `Loans.jsx`

**Interfaces:**
- Consumes: `/api/patrons`, `/api/patrons/:code/recommendations`, `/api/loans`, `/api/circulation`, `/api/qr/:code`.
- Produces: same card/table toggle, printable pass modal, loan status tabs and one-click check-in.

- [ ] **Step 1: Write the failing check**

Extend `client/scripts/check-tokens.mjs` to assert `font-serif`, `patrons_view`, `Overdue` and `check-in` appear in these page files.

Run: `node client/scripts/check-tokens.mjs`
Expected: FAIL because `font-serif` is not yet used.

- [ ] **Step 2: Rebuild patron pages**

Membership cards with borrowing meter and avatar initials, directory table, edit dialog, printable Sto. Tomas library pass with server QR image, and Add Patron form with pass success view.

- [ ] **Step 3: Rebuild loans**

Status tabs with live counts, relative due-date chips, cover thumbnails, search and one-click check-in; keep skeletons and empty states.

- [ ] **Step 4: Verify**

Run: `npm run build --prefix client && npm run lint --prefix client`
Browser: toggle views and reload; open pass modal and print preview; check in a loan; confirm tab counts update; 375px width has no horizontal overflow.
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add client/src/pages/Patrons.jsx client/src/pages/AddPatron.jsx client/src/pages/Loans.jsx client/scripts/check-tokens.mjs
git commit -m "refactor: redesign patron and loan pages"
```

### Task 6: lookup, profile and settings

**Files:**
- Rewrite: `client/src/pages/Lookup.jsx`, `Profile.jsx`, `Settings.jsx`

**Interfaces:**
- Consumes: `/api/patrons/:code/recommendations`, `/api/catalog`, `/api/profile`, `/api/settings/*`.
- Produces: same public kiosk flows, staff profile form, password/TOTP settings.

- [ ] **Step 1: Write the failing check**

Extend `client/scripts/check-tokens.mjs` to assert `Lookup.jsx` contains `font-serif`, `recommendations` and `Skeleton`, `Profile.jsx` contains `font-serif` and `/api/profile`, and `Settings.jsx` contains `font-serif` and `totp`.

- [ ] **Step 2: Rebuild the three pages**

Kiosk hero with floating search, active-loan pass and recommendation gallery plus catalog explorer; staff profile/avatar form; settings with password change and TOTP setup/verify/disable. Replace the native `prompt()` in Settings with an inline dialog field.

- [ ] **Step 3: Verify**

Run: `npm run build --prefix client && npm run lint --prefix client`
Browser: look up seeded patron and confirm recommendations render; update profile; change password validation; TOTP setup/verify/disable flow; all modals close on Escape/backdrop.
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add client/src/pages/Lookup.jsx client/src/pages/Profile.jsx client/src/pages/Settings.jsx client/scripts/check-tokens.mjs
git commit -m "refactor: redesign kiosk and account pages"
```

### Task 7: final regression sweep

**Files:**
- Modify: none (verification only)

- [ ] **Step 1: Build and lint**

Run: `npm run build --prefix client && npm run lint --prefix client`
Expected: zero errors.

- [ ] **Step 2: Route sweep**

Visit every route from `/login`: `/desk`, `/scan`, `/catalog`, `/catalog/new`, `/catalog/book/:id`, `/patrons`, `/patrons/new`, `/loans`, `/lookup`, `/profile`, `/settings`, plus an unknown route redirect. At 1440px and 375px, in light and dark themes.
Expected: no blank pages, no console errors, no horizontal overflow.

- [ ] **Step 3: API contract check**

Run: `npm test` with the API running.
Expected: all API tests still PASS; the redesign changed no endpoint behavior.
