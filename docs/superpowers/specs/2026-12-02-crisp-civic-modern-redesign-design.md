# Sto. Tomas Municipal Library — Crisp Civic Modern Frontend Redesign Spec

**Date:** 2026-12-02  
**Status:** Draft for review  
**Scope:** Complete visual, typographic, layout, and component redesign of `client/` (`Sto. Tomas Library · Dual-QR Circulation System`), preserving all backend API contracts, routes, and user workflows.

---

## 1. Intent & Why

The current frontend relies on a warm-cream (`#F6F3EE`) and copper (`#B45309`) palette paired with `Fraunces` serif headings, repetitive boxed `Panel` containers, and heavy uppercase eyebrow labels. This aesthetic clashes with the Sto. Tomas Municipal Library seal (deep civic cobalt `#002070`, archival gold `#C69214`, crisp white/slate) and makes high-density staff workflows (Dual-QR scanning, catalog tables, circulation ledgers) feel visually dated and cluttered.

The redesign establishes a **Crisp Civic Modern** design system:
- **Light-first daylight clarity** for bright municipal circulation desks and public lookup kiosks, paired with an equally intentional **midnight-slate dark mode**.
- **Architectural hairline structure** instead of stacked shadowed SaaS cards.
- **Civic Cobalt** (`#1E40AF` light / `#60A5FA` dark) grounded in the Sto. Tomas municipal seal as the single chromatic anchor.
- **Sharp geometric + tabular typography** (`Instrument Sans` + `IBM Plex Sans`, no monospace) with sentence-case labels and zero decorative clutter.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Replace the entire theme token layer (`index.css`, `tailwind.config.js`, `index.html`, `scripts/check-tokens.mjs`) with the Crisp Civic Modern system.
- Redesign the application shell (`Layout`, `Navbar`, `Sidebar`, `App` footer) to feel calm, cohesive, and spacious across desktop, tablet, and mobile.
- Refactor and upgrade all shared UI primitives (`button`, `badge`, `card`, `dialog`, `input`, `table`, `metric-card`, `empty-state`, `skeleton`) and introduce shared `PageHeader`, `Panel`, `Field`, and `BookCover`/`SpineCover` primitives to eliminate per-page boilerplate duplication.
- Redesign every page (`Login`, `Desk`, `Scan`, `Catalog`, `BookDetail`, `AddBook`, `Patrons`, `AddPatron`, `Loans`, `Lookup`, `Profile`, `Settings`) with tailored layouts and crisp visual hierarchy.
- Preserve 100% of existing API endpoints, auth/TOTP flows, QR camera scanning (`jsQR`), printable QR/member cards, ML recommendations, role gating (`isAdmin()`), and `npm run build` (`check-tokens.mjs` + `vite build`).

### Non-Goals
- Modifying backend routes, database schemas, or ML recommender logic (`server/`, `ml/`, `shared/`).
- Changing URL route paths (`/login`, `/desk`, `/scan`, `/catalog`, `/catalog/new`, `/catalog/book/:id`, `/patrons`, `/patrons/new`, `/loans`, `/lookup`, `/profile`, `/settings`).
- Adding new npm runtime dependencies (reuse `tailwindcss`, `lucide-react`, `class-variance-authority`, `clsx`, `tailwind-merge`, `jsqr`, `qrcode.react`, `react-router-dom`).

### Anti-Goals
- No warm beige/cream + terracotta serif aesthetic.
- No generic SaaS card-kit clones (identical `shadow-card` rounded boxes around every element).
- No uppercase tracked-out eyebrow labels above every heading or `→` arrows appended to button text.
- No inaccessible contrast in either light or dark mode, and no animations that ignore `prefers-reduced-motion`.

---

## 3. Design Token System

### 3.1 Color Palette

**Light Mode (Default — Daylight Civic Desk & Kiosk)**
| Token | Hex | HSL Triplet | Role |
|---|---|---|---|
| `--canvas` | `#F4F6F9` | `216 28% 96%` | Page background (cool architectural limestone) |
| `--surface` | `#FFFFFF` | `0 0% 100%` | Primary elevated sheets, panels, tables, dialogs |
| `--surface-subtle` | `#EEF2F7` | `213 33% 95%` | Table headers, recessed wells, subtle tracks |
| `--line` | `#DCE3EC` | `214 27% 89%` | Crisp 1px hairline dividers & borders |
| `--ink` | `#0F172A` | `222 47% 11%` | Primary text & headings |
| `--ink-muted` | `#475569` | `215 19% 35%` | Secondary text, metadata, placeholders |
| `--accent` | `#1E40AF` | `224 71% 40%` | Primary Civic Cobalt (CTAs, active nav, focus rings) |
| `--accent-soft` | `#EFF4FF` | `221 100% 97%` | Hover washes, active nav fill, soft badges |
| `--accent-foreground` | `#FFFFFF` | `0 0% 100%` | Text/icons on `--accent` |

**Dark Mode (`.dark` — Midnight Slate Staff Station)**
| Token | Hex | HSL Triplet | Role |
|---|---|---|---|
| `--canvas` | `#0B1120` | `222 49% 8%` | Page background (deep midnight slate) |
| `--surface` | `#111827` | `221 39% 11%` | Primary elevated sheets & panels |
| `--surface-subtle` | `#182235` | `219 38% 15%` | Table headers, recessed wells |
| `--line` | `#223047` | `217 35% 21%` | Crisp dark hairline borders |
| `--ink` | `#F1F5F9` | `210 40% 96%` | Primary text |
| `--ink-muted` | `#94A3B8` | `215 20% 65%` | Secondary text |
| `--accent` | `#2563EB` | `221 83% 53%` | Solid Civic Cobalt fill (buttons/badges, ≥ 5.1:1 contrast with white) |
| `--accent-ink` | `#60A5FA` | `213 94% 68%` | Luminous Cobalt for dark-surface text/icons/active nav labels |
| `--accent-soft` | `#172554` | `224 57% 21%` | Dark cobalt wash for active/hover states |
| `--accent-foreground` | `#FFFFFF` | `0 0% 100%` | Text/icons on `--accent` |

**Semantic Status Tokens**
- `--success`: `160 84% 25%` (`#0A7553`) light / `160 84% 31%` (`#0D9468`) solid dark (`#34D399` for dark-surface `--success-ink`)
- `--warning`: `32 88% 36%` (`#AD5E0B`) light / `38 92% 42%` (`#CE8309`) solid dark (`#FBBF24` for dark-surface `--warning-ink`)
- `--destructive`: `0 72% 42%` (`#B91C1C`) light / `0 72% 51%` (`#DC2626`) solid dark (`#F87171` for dark-surface `--destructive-ink`)
- `--info`: `201 89% 34%` (`#096FA3`) light / `201 89% 39%` (`#0B7EB8`) solid dark (`#38BDF8` for dark-surface `--info-ink`)
- Note (light mode): `--accent-ink` aliases `--accent` (`#1E40AF`) and semantic `*-ink` tokens alias their base tokens so text and solid fills share one clean API across themes while guaranteeing WCAG AA contrast in both light and dark modes.
- Legacy Tailwind aliases (`--background`, `--foreground`, `--card`, `--primary`, `--secondary`, `--muted`, `--border`, `--input`, `--ring`) continue resolving to these tokens.

### 3.2 Typography
Loaded via Google Fonts in `client/index.html`:
- **Display & Headings (`font-display`)**: `Instrument Sans` (500, 600, 700) — tight tracking (`-0.025em`) for page titles, section headers, and KPI figures.
- **UI & Body (`font-sans`)**: `IBM Plex Sans` (400, 500, 600, 700) — crisp civic legibility in tables, forms, and long-form notices (`max-w-[72ch]` for prose).
- **Codes & Identifiers (`font-sans`)**: `IBM Plex Sans` with `tabular-nums` — accession numbers (`B-COPY-001`), patron IDs (`P-0001`), call numbers, and TOTP inputs.
- Note: `tailwind.config.js` keeps `fontFamily.display` and `fontFamily.sans` explicitly configured; there is no monospace family. Labels, table heads, and section headings use **sentence case** (`Title & author`, `Shelf location`) rather than all-caps tracking.

### 3.3 Radius, Elevation & Motion
- **Radius**: Crisp architectural rounding (`--radius: 0.625rem` / `10px` for panels and dialogs, `8px` for buttons/inputs, `6px` for inner chips/thumbnails, `9999px` strictly for status badges and avatars).
- **Elevation**: Resting panels sit flat on `--surface` with a `1px solid hsl(var(--line))` hairline border (no fuzzy drop shadow). Shadows are reserved for floating popovers, sticky bars, and `Dialog` modals (`shadow-elevated`).
- **Motion**: Crisp `150ms` ease-out transitions on interactive state changes; `fadeInUp` limited to initial route entrance (`motion-safe`); `prefers-reduced-motion: reduce` disables all non-essential transitions and animations.

---

## 4. Shell & Shared Component Architecture

### 4.1 Application Shell (`Layout.jsx`, `Navbar.jsx`, `Sidebar.jsx`, `App.jsx`)
```
+------------------------------------------------------------------+
| [Seal] Sto. Tomas Library   [ Quick jump (Ctrl+K) ]   [Theme][U] |  <- 56px slim top bar
+--------------------+---------------------------------------------+
| Circulation        | PageHeader (Title, Context, Primary Action) |
|  • Desk            |---------------------------------------------|
|  • Dual-QR Station |                                             |
|                    |  Main Workspace (max-w-[1440px], left-      |
| Management         |  aligned structural flow, crisp hairline    |
|  • Catalog         |  panels & tables)                           |
|  • Patrons         |                                             |
|  • Loans           |                                             |
|                    |                                             |
| Public Kiosk       |  Subtle inline footer                       |
|  • Book Lookup     |                                             |
+--------------------+---------------------------------------------+
```
- **Navbar (`h-14` / `56px`)**: Clean `--surface` header with `1px` bottom hairline, mobile drawer toggle, Sto. Tomas seal + crisp wordmark (`Instrument Sans`), centered pill-style `Ctrl+K` quick-jump bar, theme toggle button, and staff account dropdown (with clean avatar + sign-out dialog).
- **Sidebar (`w-64` expanded / `w-16` collapsed)**: Clean left navigation rail on `--surface` with `1px` right hairline, collapsible via an integrated rail toggle button. Active item uses `--accent-soft` fill + bold `--accent-ink` text + crisp left `3px` cobalt indicator bar.
- **Public Kiosk Unauthenticated Mode (Design Call)**: When `/lookup` is visited without a staff token (`!localStorage.getItem('token')`), `Layout` hides the staff sidebar, `Ctrl+K` quick-jump staff launcher, and staff profile menu, replacing them with a locked-down Kiosk header (Sto. Tomas seal + wordmark linking to `/lookup`, theme toggle, and a `Staff Sign In` button to `/login`). When signed in as staff, `/lookup` stays integrated inside the full staff shell.
- **Footer**: Quiet, single-line muted caption at the bottom of the scroll container.

### 4.2 Shared Primitives (`client/src/components/ui/`)
New shared components to eliminate duplication across pages:
1. `page-header.jsx` (`PageHeader`): Standardizes page title (`font-display`), concise 1-line description, optional breadcrumb/back link, and right-aligned action buttons.
2. `panel.jsx` (`Panel`, `PanelHeader`): Replaces duplicated local `function Panel` across 8+ pages with consistent `rounded-[10px] border border-line bg-surface`.
3. `book-cover.jsx` (`SpineCover`): Consolidates the duplicated `SpineCover` helper (used in `Desk`, `Scan`, `Catalog`, `BookDetail`, `AddBook`, `Loans`, `Lookup`) into one component with crisp spine binding stripe, legible contrast, and uploaded photo support (`Cover`).
4. `field.jsx` (`Field`): Consolidates duplicated local `function Field` across `Patrons`, `AddPatron`, `Profile` with sentence-case label, required asterisk, and hint/error slot.
5. **Upgraded existing primitives**:
   - `button.jsx`: Crisp `rounded-lg`, distinct `default` (cobalt), `secondary`, `outline`, `ghost`, `soft`, `destructive` variants with clean focus rings.
   - `badge.jsx`: Crisp semantic pills with optional status dot.
   - `table.jsx`: Clean `--surface-subtle` header row, sentence-case headers, hairline row dividers, generous cell padding, and subtle row hover.
   - `input.jsx`: `h-10` comfortable hit target, `--surface` background, `--line` border, cobalt focus ring.
   - `dialog.jsx`: Clean modal surface with crisp header divider and smooth backdrop blur.
   - `metric-card.jsx`, `empty-state.jsx`, `skeleton.jsx`: Updated to new radius, flat hairline surfaces, and smooth `--surface-subtle` shimmer.

---

## 5. Page-by-Page Redesign Blueprint

1. **Login (`/login`)**:
   - Asymmetric split (`lg:grid-cols-[1.1fr_0.9fr]`).
   - Left panel: Deep Civic Cobalt (`#0F295C` → `#172554`) architectural masthead with subtle CSS hairline grid texture, Sto. Tomas Municipal Seal, station badge (`Circulation Terminal`), headline, 3 clean horizontal feature rows with hairline dividers (not boxed triplets), and RA 10173 data privacy compliance notice.
   - Right panel: Airy `--canvas` with theme toggle, centered sign-in sheet (`max-w-md`) on `--surface`, clean username/password inputs with show/hide toggle, error alert, and 2FA TOTP verification step.
2. **Desk Dashboard (`/desk`)**:
   - `PageHeader` with greeting + primary `"Open Dual-QR Station"` button.
   - **Unified KPI Strip (Design Call)**: `MetricCard` (`components/ui/metric-card.jsx`) gains a `variant="strip"` (borderless cell inside a single framed `--surface` 4-column container with `divide-y sm:divide-y-0 sm:divide-x divide-line`) so the 4 KPIs (`Catalog Titles`, `Active Borrowings`, `Overdue Attention`, `Circulation Volume`) form one cohesive civic ledger strip while preserving all 4 interactive slide-over KPI drawers (`'catalog'`, `'active'`, `'overdue'`, `'volume'`) and `check-tokens.mjs` compliance.
   - **Asymmetric Main Grid (`lg:grid-cols-[1.35fr_0.65fr]`)**:
     - Left column: **8-Month Circulation Activity** bar chart (clean cobalt bars, hover tooltips, peak/total summary pills, plus compact Top Genre / Top Title / Top Reader strip) + **Recent Circulation Ledger** table.
     - Right column: **Overdue Attention Queue** (1-click `"Return"` action per row) + **Most Borrowed Titles** ranked list.
3. **Dual-QR Station (`/scan`)**:
   - `PageHeader` with live station status pill + interactive **3-step progress bar** (`1. Patron identity` → `2. Book copy barcodes` → `3. Authorize transaction`).
   - **Preserved 3-step multi-book batch workflow (Design Call)** inside a redesigned 2-column workbench (`lg:grid-cols-[1.2fr_0.8fr]`):
     - Left column: Active step workspace — Step 1 identifies patron via camera QR (`getUserMedia` + `jsQR`) or manual `P-XXXX` input; Step 2 scans/adds `1..N` book copies (`B-COPY-XXXX`) into a live checkout/return queue; Step 3 authorizes `POST /api/circulation` (`checkout` or `return`) for the queued copies and displays the itemized transaction receipt plus post-transaction ML `"Readers also borrow"` recommendations (`r.recommendations`).
     - Right column: Persistent live **Transaction Summary & Context Rail** — shows the verified Patron Card + borrowing meter (`count / 3`), live queued copies count, and recent shift activity stream (`GET /api/loans`).
4. **Catalog & Copies (`/catalog`), Book Detail (`/catalog/book/:id`), Add Book (`/catalog/new`)**:
   - **Catalog**: Unified filter toolbar (search input, genre chips, availability filter, Grid/Table toggle, Admin `"Add Book"` CTA). Grid cards feature `SpineCover`, title/author, call number (`font-sans`), availability fraction, and quick inspect; Table view offers dense scannable rows.
   - **Book Detail**: Back link, large `SpineCover` + bibliographic metadata header, copy inventory table (`Copy code`, `Status`, `Condition` dot badge, `Borrower / Due`, `Actions`: Condition editor dialog + Printable QR label modal).
   - **Add Book**: 2-column split (Form fields + cover image uploader on left; live `SpineCover` & catalog preview + copy count stepper on right; post-creation QR print sheet).
5. **Patrons Directory (`/patrons`) & Add Patron (`/patrons/new`)**:
   - **Patrons**: Search + Grid/Table toggle + Admin `"Register Patron"` CTA. Cards display avatar/initials, patron code (`font-sans`), `BorrowingMeter`, and quick actions (`Edit`, `Member Card QR`, `Print`). Includes `Dialog` for editing patron details and printable **Municipal Library Member Card** modal featuring the Sto. Tomas seal + QR code.
   - **Add Patron**: Clean sectioned intake form (Personal details, Contact & Address, Photo upload) with live member card preview and generated QR pass screen on submit.
6. **Circulation Activity (`/loans`)**:
   - `PageHeader` + segmented filter tabs (`All loans`, `Active`, `Overdue`, `Returned`) + live search input.
   - Full-width hairline ledger table with `SpineCover`, borrower info, checkout/due dates, semantic status pill, 1-click `"Check in"` button, and Loan Detail modal.
7. **Public Book Lookup (`/lookup`)**:
   - Clean tab switch (`Catalog Explorer` | `My Borrower Pass`).
   - Prominent hero search bar + genre/availability filters + Grid/Table catalog view.
   - Borrower Pass tab: Patron code lookup (`P-0001`), active loans + due countdown, and personalized ML book recommendations grid.
8. **Profile (`/profile`) & Settings (`/settings`)**:
   - Clean 2-column settings layout: Staff avatar & role summary card + editable personal/address fields on Profile; Password update form + Two-Factor Authentication (TOTP QR setup/verify + disable confirmation dialog) on Settings.

---

## 6. Verification & Token Guardrail Updates

Because `client/package.json` runs `node scripts/check-tokens.mjs` inside `npm run build`, `check-tokens.mjs` must be updated in lockstep with the new token system:
- Replace `font-serif` assertions with `font-display` (`Instrument Sans` display token in `tailwind.config.js` and pages/layouts).
- Keep all CSS variable checks (`--canvas`, `--surface`, `--surface-subtle`, `--line`, `--ink`, `--accent`, `.dark`, `@keyframes shimmer`, `prefers-reduced-motion`) and all functional behavior assertions (`totpRequired`, `MetricCard`, `Skeleton`, `getUserMedia`, `jsQR`, `B-COPY`, `/api/circulation`, `catalog_view`, `patrons_view`, `/api/qr/`, `Overdue`, `check-in`, `recommendations`, `/api/profile`, `totp`).
- Run `npm run check`, `npm run lint` (if applicable), and `npm run build` in `client/`, plus visually inspect key routes in the browser after implementation.
