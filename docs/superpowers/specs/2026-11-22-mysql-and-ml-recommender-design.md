# MySQL Migration, ML Recommender and Frontend Redesign — Design Specification

**Date:** 2026-11-22
**Status:** Draft for approval
**Scope:** `D:\Kurbs\System\LibrarySystem-Prototype`

## 1. Intent and why

The client wants a lightweight setup. The prototype currently depends on a hosted SQL Server instance (`db72050.public.databaseasp.net`) and a hand-written 25-line recommender that scores books by same author, same genre, co-borrow count and popularity. The user decided to:

1. Move persistence from SQL Server to a local MySQL-compatible database, **first**.
2. Replace the heuristic recommender with a **machine-learning** recommender: train offline in Python, export the learned factors, and score inside Express so production still needs only Node.

The thesis paper must eventually be reframed: Chapter 1 currently argues that collaborative filtering needs high-end servers and explicitly promises a lightweight multi-strategy engine "without … high-end machine learning infrastructure" (paras. 136–147, 217). Updating the paper is a **separate follow-up**, not part of this build.

## 2. Goals / non-goals / anti-goals

**Goals**
- All 19 existing API endpoints keep the same paths, payloads and status codes. The frontend may be rebuilt freely as long as it consumes the same API.
- Replace the current mixed visual languages with one coherent redesign across every route, layout and shared component; the existing app is considered visually unacceptable and needs a full rebuild, not a touch-up.
- Local development works against a MySQL-compatible server with no cloud database and no Python runtime at serve time.
- Recommendations come from a trained model artifact, with the old heuristic retained only as the popularity/cold-start baseline.
- An offline evaluation script reports Precision@K, Recall@K and MRR@K (K = 3, 5, 10) against baseline methods, using the 80/20 temporal split already specified in the thesis.

**Non-goals**
- No new endpoints, no online A/B testing, no deep-learning/deep-recommender model. UI redesign is in scope.
- No scheduled retraining service; retraining is a manual command in phase 2.
- No rewrite of the thesis documents in this build.

**Anti-goals**
- Adding a second always-running runtime (Python/Flask/FastAPI microservice) to production.
- Breaking the `POST /api/circulation` single-request transaction or its `ms` timing log.
- Requiring live seeded IDs (1–5) to be hard-coded in application logic beyond what `seed.sql` already does.

## 3. Constraints and current state

- Local server is **MariaDB 10.11.16** under XAMPP at `C:\xampp\mysql\bin\mysql.exe`; phpMyAdmin responds at `http://localhost/phpmyadmin/`; root has no password locally. The `mysql2` driver works with both MySQL and MariaDB; the design targets this MariaDB version.
- `db/schema.sql` is the base schema only; five `migrate-*.sql` files add condition, condition notes, cover, patron-intake and profile/TOTP columns. The effective schema is base + migrations.
- All SQL lives in `server/index.js`; `server/db.js` owns the connection pool. The T-SQL constructs to remove: `OUTPUT INSERTED`, `SELECT TOP 1`, `SYSDATETIME()`, `@name` parameters, `NVARCHAR`, `BIT`, `IDENTITY`, `GO` batch separators.
- `npm test` uses `node --test`; two test files (`db.test.js`, `recommender.test.js`) are pure, and the rest need a live server/database on port 4000.
- Recommendation output must stay `{ id, title }[]` with length 5; `ms` must still be written to `Logs`.

## 4. Approaches

### Database migration

There is one sensible path: swap `mssql` for `mysql2/promise` and keep the `getPool()` interface, rewriting the SQL dialect in place. A dual-database abstraction or ORM would add dependencies against the lightweight goal and buy nothing — there is one target database and no plan to support both.

### Recommender

| Approach | Trade-off |
|---|---|
| **A. Offline Python training → exported factors → Express dot-product scoring** (chosen) | Mature ALS/hybrid algorithms, one production runtime, cold-start via metadata. Costs a build-time Python step and a retraining command. |
| B. In-process JS matrix factorization (`ml-matrix`) | Smallest dependency tree, but hand-building hybrid/cold-start logic and fewer canonical references for the thesis. |
| C. Live Python microservice | Easiest frequent retraining, but adds a second runtime and contradicts the lightweight requirement. |

Recommendation: **A**, with the current heuristic kept as the popularity baseline and cold-start fallback. Within A, use weighted ALS from `implicit` (actively maintained) and add an explicit author/genre similarity term in Express; LightFM is not required, because its metadata-in-embedding design would duplicate that term and its library is quiet since 2023. This decision fixes the artifact shape: user/item vectors + ID maps + metadata + popularity ranks.

## 5. Decided implementation shape

### Phase 1 — MySQL/MariaDB migration

1. Replace `mssql` with `mysql2` in `package.json`; rewrite `server/db.js` to return a `mysql2/promise` pool plus a thin transaction helper (`getConnection` / `beginTransaction` / `commit` / `rollback` / `release`). Keep `getPool()` exported.
2. Consolidate `db/schema.sql` into the effective final schema, MariaDB-compatible:
   - `INT AUTO_INCREMENT PRIMARY KEY`
   - `VARCHAR(n) CHARACTER SET utf8mb4` for the former `NVARCHAR` columns; `LONGTEXT` for `Books.cover` (base64 data URL)
   - `TINYINT(1)` for `active`, `totpEnabled`
   - `DATETIME DEFAULT CURRENT_TIMESTAMP` instead of `DATETIME2 DEFAULT SYSDATETIME()`
   - `CHECK` constraints retained (MariaDB 10.11 enforces them)
   - `ENGINE=InnoDB` for FK support; indexes created inline
   - Remove `GO`; drop the `migrate-*.sql` files from the setup path (retain them as historical record)
3. Rewrite `server/index.js` SQL with `?` placeholders:
   - `OUTPUT INSERTED.id` / `OUTPUT INSERTED.*` → `insertId` or a follow-up `SELECT` inside the same transaction
   - `SELECT TOP 1 …` → `SELECT … LIMIT 1`
   - `SYSDATETIME()` → `NOW()`
   - `COALESCE(MAX(CAST(SUBSTRING(code, 3, 10) AS UNSIGNED)), 0)` for code allocation
   - All `39` error-number checks for duplicate keys preserved in behavior (MySQL uses 1062)
4. Update `db/seed.sql` with the same users (bcrypt hashes), patrons, books and 6 copies, using MySQL syntax.
5. Update `.env.example` to `DB_HOST`, `DB_PORT=3306`, `DB_USER`, `DB_PASSWORD`, `DB_NAME=LibraryDB`, `JWT_SECRET`, `PORT`; remove `DB_ENCRYPT` / `DB_TRUST_SERVER_CERT`.
6. Update the tests to the new dialect while keeping their assertions; document setup steps in the design/plan (create database, run `schema.sql` and `seed.sql`, set `.env`, `npm start`, `npm test`).
7. Verification: `npm test` passes against the local MariaDB instance; manual smoke check of login → catalog → checkout → return with a browser or `demo.js`.

### Phase 2 — ML recommender (starts only after phase 1 is verified)

1. Keep `server/recommender.js` as the baseline scorer; add `server/ml-recommender.js` that loads a versioned `model.json` at startup and scores candidates as `dot(userVector, itemVector) + metadata similarity`, with the baseline scorer as fallback for cold-start patrons/books and when the artifact is missing.
2. Add a Node export script (`server/export-training-data.js`) that reads patron codes, catalog metadata and loan rows from MariaDB into `ml/data/training.json`. This avoids adding a Python database driver.
3. Add `ml/train.py` (Python 3.12, `implicit`, `numpy`) that builds an implicit-feedback user×book matrix (loan count as confidence), trains weighted ALS, and writes `ml/artifacts/model.json` atomically. Include the model version, training date, user/item ID maps, author/genre metadata and popularity ranks in the artifact.
4. Add `ml/evaluate.py`: split loans globally by checkout time at the 80th percentile row count into train/test; report Precision@K, Recall@K, MRR@K at K = 3/5/10 plus a paired t-test against popularity and heuristic baselines. Two relevance rules are reported separately: (a) strict — the title appears in that patron's held-out loans, the defensible primary metric; (b) thesis rule — held-out borrow **or** metadata match with the patron's history, as defined in thesis para. 252, reported as a secondary number for the paper. Patrons with no training history form a cold-start cohort scored by popularity only. Print a report suitable for thesis Chapter 3.
5. Preserve the API contract: `POST /api/circulation` and `GET /api/patrons/:code/recommendations` still return `{ id, title }[]`, still record `ms` in `Logs`, and still resolve inside the existing transaction where applicable.
6. Add unit tests for scoring with a small fixture model; keep the existing baseline tests.

### Phase 3 — Full frontend redesign

This is a third, independent workstream triggered by the user's assessment that the current system looks unacceptable. It runs after phase 1 (and can follow or run alongside phase 2, since the API contract stays fixed).

1. Audit the existing 12 routes, `Layout`/`Navbar`/`Sidebar`, the UI primitives and `index.css`; identify the current mixed visual languages (`DESIGN.md` Linear-dark tokens, the Cellwego spec, the Reading Room spec, the page-layout spec) and replace them with **one** coherent system rather than layering another theme on top.
2. Define one design system: palette, typography, spacing, radii, elevation, motion, light/dark themes, and component states; write it as the new source of truth and mark the older specs as historical.
3. Rebuild the shell and all pages around that system: circulation desk, dual-QR scan station, catalog/copies, patrons, loans, public lookup kiosk, login, profile and settings. Keep every existing workflow and API call working.
4. Keep the current functional behaviors: view toggles, modals, skeleton loading, camera/manual QR entry, condition updates, printable QR labels/passes, theme toggle, and the recommendation receipt/kiosk sections.
5. Verify with `npm run build` and `npm run lint` in `client/`, then exercise the golden paths in a browser at desktop and mobile widths in both themes before calling it done.

### Data note

The seed dataset is ~5 books, 3 patrons and 6 copies, with no loans, so learned factors will be weak until real history exists. For pipeline verification, include a deterministic synthetic-loan generator (seeded RNG, ~30 patrons, ~40 books, ~600 loans with author/genre affinity) that writes `ml/data/demo-loans.json`; the generated numbers validate code paths only and must not be presented as thesis results. The evaluation script is structured so real historical loan records can be dropped into `ml/data/training.json` later. Any accuracy claim in the thesis must wait for real data.

## 6. What is left to the builder

- Exact local connection settings (host/user/password/database) in `.env`; default to `127.0.0.1:3306`, `root`, empty password, `LibraryDB` for this XAMPP install.
- File naming inside `ml/`, and specific factor dimensionality/regularization (start at 32–64 factors and tune on the evaluation split).
- Keep the five `migrate-*.sql` files as historical artifacts but exclude them from setup.
- Keep the filename `recommender.js` for the baseline scorer.
- **Open question for the user:** are real historical loan records available for the thesis evaluation? If yes, the plan gains a CSV importer and evaluation uses real data; if no, phase 2 verifies with synthetic demo loans only and reports no accuracy claims.
- **Open question for the user:** what visual direction should the redesign take? The user has rejected the current look but has not named a target; no mockups or external references have been supplied, so the design direction must be settled before phase 3 work begins.

## 7. Approval gate

No code edits until the user approves this document. After approval, invoke `superpowers:writing-plans` to produce the step-by-step implementation plan.
