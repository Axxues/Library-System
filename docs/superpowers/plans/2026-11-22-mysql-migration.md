# MySQL Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move the library-system API from SQL Server to the local MariaDB 10.11 instance without changing any endpoint contract.

**Architecture:** Replace `mssql` with `mysql2/promise`, keep the `getPool()` interface, consolidate the base schema plus all five migrations into one MariaDB-compatible `db/schema.sql`, and rewrite each T-SQL construct in `server/index.js` with positional `?` parameters and a `getConnection`/transaction helper. Frontend and ML work are separate plans.

**Tech Stack:** Node 24, Express 5, mysql2, bcryptjs/jsonwebtoken/otplib/qrcode, `node --test`, MariaDB 10.11.16 under XAMPP.

**Spec:** `docs/superpowers/specs/2026-11-22-mysql-and-ml-recommender-design.md` (Phase 1)

## Global Constraints
- Local DB: `127.0.0.1:3306`, user `root`, empty password, database `LibraryDB`; values come from `.env`, never hard-coded.
- All 19 API paths, payloads, status codes and response shapes stay unchanged.
- Keep `getPool()` exported from `server/db.js`.
- Keep `migrate-*.sql` files on disk as historical artifacts; setup uses only `schema.sql` + `seed.sql`.
- Git in this workspace reports "dubious ownership"; resolve `safe.directory` with the user before any commit step. Do not commit without that approval.
- `npm test` requires the API running on `http://localhost:4000` for the live tests.

## Review Focus
- Duplicate code allocation: `MAX()+1` collisions must be retried using MySQL error 1062, not the old 2627/2601 — pinned in Task 3.
- Base64 cover/avatar payloads: `NVARCHAR(MAX)` becomes `LONGTEXT`; 200KB/50KB validation limits stay — pinned in Task 3.
- Condition CHECK values Good/Worn/Damaged survive the dialect change — pinned in Task 2.
- TOTP/profile secrets must stay out of responses; `PROFILE_COLS` unchanged — pinned in Task 4.
- Seed login (`staff1` / `staff123`) must keep working after bcrypt hashes move to MariaDB — pinned in Task 2.

---

### Task 1: mysql2 pool and failing connection test

**Files:**
- Modify: `package.json:8-17`
- Modify: `server/db.js:1-29`
- Modify: `test/db.test.js:1-9`
- Modify: `.env.example`

**Interfaces:**
- Consumes: environment variables `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`.
- Produces: `getPool()` → `mysql2/promise` pool; `sql` re-export removed; `getTransaction()` → `{ conn, commit, rollback, release }`.

- [ ] **Step 1: Write the failing test**

Replace `test/db.test.js` with a mysql2-style test:
```js
const test = require('node:test');
const assert = require('node:assert');
const { getPool } = require('../server/db');
test('pool connects', async () => {
  const [rows] = await (await getPool()).query('SELECT 1 AS ok');
  assert.strictEqual(rows[0].ok, 1);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/db.test.js`
Expected: FAIL with "pool.request is not a function" or connection error before the rewrite.

- [ ] **Step 3: Implement the pool**

In `server/db.js`, connect with `mysql2/promise.createPool({ host, port, user, password, database, charset: 'utf8mb4', namedPlaceholders: false, waitForConnections: true, connectionLimit: 10 })`. Export `getPool` and `getTransaction`, which gets a connection, calls `beginTransaction()`, and returns `{ conn, commit, rollback, release }`. Remove the `sql` export. In `package.json`, replace `mssql` with `mysql2`. Update `.env.example` keys to `DB_HOST`, `DB_PORT=3306`, `DB_USER`, `DB_PASSWORD`, `DB_NAME=LibraryDB`, `JWT_SECRET`, `PORT`; remove `DB_ENCRYPT` and `DB_TRUST_SERVER_CERT`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/db.test.js`
Expected: PASS as soon as the mysql2 pool connects; no tables are required for this task.

- [ ] **Step 5: Commit**

```bash
git add package.json server/db.js test/db.test.js .env.example
git commit -m "refactor: switch database pool to mysql2"
```

### Task 2: consolidated MariaDB schema and seed

**Files:**
- Rewrite: `db/schema.sql`
- Rewrite: `db/seed.sql`
- Modify: `test/db.test.js`
- Keep unchanged: `db/migrate-*.sql`

**Interfaces:**
- Consumes: effective schema = base schema + five migrations from the old setup.
- Produces: one `db/schema.sql` that creates `LibraryDB` with all columns, and `db/seed.sql` with 2 users, 3 patrons, 5 books, 6 copies.

- [ ] **Step 1: Write the failing schema test**

Append to `test/db.test.js`:
```js
test('effective columns and defaults exist', async () => {
  const pool = await getPool();
  const [cols] = await pool.query(
    "SELECT TABLE_NAME, COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=?", [process.env.DB_NAME || 'LibraryDB']
  );
  const names = new Set(cols.map((c) => `${c.TABLE_NAME}.${c.COLUMN_NAME}`));
  for (const c of ['BookCopies.condition','BookCopies.conditionNote','Books.cover','Patrons.avatar','Users.totpSecret','Users.accent']) {
    assert.ok(names.has(c), 'missing column ' + c);
  }
  const [checks] = await pool.query(
    "SELECT CHECK_CLAUSE FROM information_schema.CHECK_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=? AND CHECK_CLAUSE LIKE '%Damaged%'", [process.env.DB_NAME || 'LibraryDB']
  );
  assert.ok(checks.length >= 1, 'condition CHECK missing');
  const [patrons] = await pool.query('SELECT COUNT(*) AS n FROM Patrons');
  assert.ok(patrons[0].n >= 3, 'expected >=3 seeded patrons');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/db.test.js`
Expected: FAIL on a missing effective column when using the old base schema.

- [ ] **Step 3: Write MariaDB schema and seed**

In `db/schema.sql`: `CREATE DATABASE IF NOT EXISTS LibraryDB CHARACTER SET utf8mb4; USE LibraryDB;`; six tables with `INT AUTO_INCREMENT PRIMARY KEY`, `VARCHAR(n) CHARACTER SET utf8mb4` for former NVARCHAR columns, `LONGTEXT` for `Books.cover`, `TINYINT(1)` for flags, `DATETIME DEFAULT CURRENT_TIMESTAMP`, `CHECK (...)` constraints, `ENGINE=InnoDB`, and the two `Loans` indexes. In `db/seed.sql`, insert the same bcrypt hashes, patrons, books and six copies using MySQL syntax.

- [ ] **Step 4: Apply schema and seed**

Run: `/c/xampp/mysql/bin/mysql.exe -u root < db/schema.sql && /c/xampp/mysql/bin/mysql.exe -u root < db/seed.sql`
Expected: no errors; `SHOW TABLES` lists Users, Patrons, Books, BookCopies, Loans, Logs.

- [ ] **Step 5: Run tests**

Run: `node --test test/db.test.js`
Expected: PASS, including the seed-login prerequisite check via a separate login request in Task 4.

- [ ] **Step 6: Commit**

```bash
git add db/schema.sql db/seed.sql test/db.test.js
git commit -m "refactor: consolidate schema for MariaDB"
```

### Task 3: catalog, copies and patron endpoints

**Files:**
- Modify: `server/index.js:25-137`
- Modify: `test/catalog.test.js`
- Modify: `test/patrons.test.js`

**Interfaces:**
- Consumes: `getPool()` from Task 1.
- Produces: unchanged `GET/POST /api/catalog`, `PATCH /api/copies/:code/condition`, `GET/POST/PUT /api/patrons` response shapes.

- [ ] **Step 1: Write the failing dialect tests**

Rewrite the information_schema queries in `test/catalog.test.js` and `test/patrons.test.js` to MariaDB syntax: `SELECT COLUMN_DEFAULT FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=? AND TABLE_NAME='BookCopies' AND COLUMN_NAME='condition'`, and `SELECT CHECK_CLAUSE FROM information_schema.CHECK_CONSTRAINTS ... LIKE '%Worn%'`. Keep every existing assertion (condition round-trip, 500-char note limit, name composition, 404/400 cases, duplicate-code retry). Add assertions that (a) two rapid `POST /api/catalog` calls with `copies: 2` produce ascending unique `B-COPY-*` codes, (b) a cover string over 200,000 characters returns 400, and (c) an avatar over 50,000 characters returns 400.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test test/catalog.test.js test/patrons.test.js`
Expected: FAIL because the server still uses `pool.request()` / T-SQL.

- [ ] **Step 3: Rewrite the endpoint SQL**

Use `pool.query(sql, params)` with `?` placeholders everywhere; replace `OUTPUT INSERTED.*` with `INSERT ...` followed by `SELECT ... WHERE code=?` in the same pool connection; replace `SYSDATETIME()` with `NOW()`; use `COALESCE(MAX(CAST(SUBSTRING(code, 3, 10) AS UNSIGNED)),0)` for code allocation; treat MySQL error `1062` as the duplicate-code retry signal. Keep all request validation and error messages verbatim.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test test/catalog.test.js test/patrons.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add server/index.js test/catalog.test.js test/patrons.test.js
git commit -m "refactor: catalog and patron SQL for MariaDB"
```

### Task 4: circulation, recommendations, profile and settings endpoints

**Files:**
- Modify: `server/index.js:141-263`
- Modify: `test/profile.test.js`
- Add: `test/circulation.test.js`

**Interfaces:**
- Consumes: `getTransaction()` from Task 1, `recommend()` from `server/recommender.js`.
- Produces: unchanged `POST /api/circulation` response `{ loan, recommendations, ms, condition }`, `GET /api/patrons/:code/recommendations`, auth/TOTP and profile/settings endpoints.

- [ ] **Step 1: Write the failing integration tests**

In `test/circulation.test.js`, log in as `staff1`, POST `/api/circulation` with a seeded patron/copy, assert 200, `recommendations.length === 5`, `typeof ms === 'number'`, copy status `Borrowed`; POST a return and assert status `Available`. Assert invalid patron/copy returns 400 with no partial `Loans` row. In `test/profile.test.js`, add an assertion that `GET /api/profile` does not expose `hash` or `totpSecret` after the dialect rewrite.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test test/circulation.test.js test/profile.test.js`
Expected: FAIL because the transaction helper and SQL dialect are not yet used.

- [ ] **Step 3: Rewrite transaction-based handlers**

In `/api/circulation` and `/api/patrons/:code/recommendations`, acquire a connection via `getTransaction()`, run all queries on `conn.query(sql, params)`, commit on success and rollback on any error, then release. Replace `SELECT TOP 1` with `LIMIT 1`, `SYSDATETIME()` with `NOW()`, and `OUTPUT INSERTED.*` with `insertId` or follow-up `SELECT`. Rewrite auth/TOTP/profile/settings queries with `?` placeholders; keep `PROFILE_COLS` and all validation unchanged.

- [ ] **Step 4: Run full test suite**

Run: `npm test` with the server running on port 4000.
Expected: all test files PASS.

- [ ] **Step 5: Commit**

```bash
git add server/index.js test/circulation.test.js test/profile.test.js
git commit -m "refactor: circulation and account SQL for MariaDB"
```

### Task 5: end-to-end smoke verification

**Files:**
- Modify: none (verification only)

**Interfaces:**
- Consumes: running server, seeded MariaDB database.

- [ ] **Step 1: Run full tests**

Run: `npm test`
Expected: all PASS with zero failures.

- [ ] **Step 2: Run the demo smoke script**

Run: `node demo.js`
Expected: checkout flips copy to Borrowed, five recommendations returned, return flips to Available.

- [ ] **Step 3: Check the frontend still builds**

Run: `npm run build --prefix client`
Expected: build succeeds; no API-related changes were needed in `client/`.

- [ ] **Step 4: Commit verification note if needed**

No code changes expected; record the test output in the PR/issue description rather than committing generated logs.
