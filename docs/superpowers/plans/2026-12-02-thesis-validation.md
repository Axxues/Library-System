# Thesis Chapter 2 Validation + Concurrency Testing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prove the system implements the thesis Chapter 2 formulas correctly, evaluate the recommender and the single-execution pipeline on a large seeded dataset, and shake out defects under 10/50/100 concurrent users plus real browser tabs.

**Architecture:** Everything runs against an isolated `LibraryDB_test` database and a second API instance on `:4001`. Pure formula modules (`metrics.js`, `stats.js`) are tested against hand-computed fixtures shared with Python. Heavy runs are CLI scripts in `server/scripts/validation/` that write JSON into a temp results dir; a report builder renders them to Markdown. Defects found are fixed with regression tests (spec fix policy).

**Tech Stack:** Node 24 (`node:test`, built-in `fetch`), mysql2, Python 3.12 (`implicit`, `scipy`, `numpy` already installed), MariaDB on XAMPP, in-app browser tool.

**Spec:** `docs/superpowers/specs/2026-12-02-thesis-validation-design.md`

**Deviation from spec §4.3 (improves fidelity):** the standalone tri-hybrid ranker is evaluated in Node by calling production `recommend()` directly (no Python port, so no Node/Python parity test is needed). `ml/evaluate.py` is still run for ALS/popularity/heuristic/t-test numbers and its formulas are checked via shared fixtures.

## Global Constraints

- Never write to `LibraryDB` or `server/ml/artifacts/model.json`; every DB-writing script calls `assertTestDb()` first. Never `git add -A`: the tree has unrelated uncommitted UI work, so every commit lists explicit paths (`git add <paths>` then `git commit -m "<msg>" -- <paths>`).
- Test API: `DB_NAME=LibraryDB_test PORT=4001 ML_AUTO_TRAIN=0 ML_MODEL_PATH=<tmp>/model-full.json`. Test client: `VITE_API_URL=http://localhost:4001`, port `5174`.
- Reports and CLI output carry the banner `SYNTHETIC DATA - NOT THESIS RESULTS (pipeline verification only)`.
- Thesis constants: K in {3,5,10}; 80/20 chronological split; bands 0.70 / 0.50 / 0.30 (precision, recall, MRR); LRR bands 40.0 / 20.0 / 5.0 (%); paired t-test n=100, df=99, alpha=0.05 two-tailed; Likert weights 1-5, SD uses N-1; scale 4.21 / 3.41 / 2.61 / 1.81. `borrowLimit` = 3 (`shared/policy.json`).
- No new npm dependencies. Pure-function tests live in `server/test/validation-*.test.js` and must not need the API or DB.
- Run Node commands from `D:\Kurbs\System\LibrarySystem-Prototype\server`.

## Review Focus

Failure modes the spec implies but no task's happy path covers (each has a pinning test in the task that owns the code):
1. **Pool saturation at 50/100 VUs** (`connectionLimit 10`, `queueLimit 20`): expect `503 {"error":"server busy, try again"}` back-pressure, never 500, hangs, or broken invariants. (Task 7)
2. **Shared-IP rate limits** (login 60/min, kiosk 120/min, 8 failed logins/15 min): expect `429` with `Retry-After`, never 5xx; logins must be shared tokens, not 100 fresh logins. (Task 7)
3. **Edge patrons/codes**: cold-start patron, unknown code `P-9999`, SQL-ish code `' OR 1=1 --`, 10,000-char code, patron who already borrowed every title: expect 404/empty or popularity list, never 500. (Task 5)
4. **Corrupt/partial/synthetic model artifact swapped mid-flight**: expect baseline recommendations, zero 5xx. (Task 7)
5. **Same-copy and borrow-limit races**: exactly one winner per copy; exactly 3 loans per patron. (Task 7)

---

### Task 1: Isolation harness (test DB, test API, prod fingerprint, ML_MODEL_PATH)

**Files:**
- Create: `server/scripts/validation/config.js`, `setup-test-db.js`, `start-test-api.js`, `prod-fingerprint.js` (all in `server/scripts/validation/`)
- Modify: `server/ml/model.js:5` (honor `ML_MODEL_PATH`)
- Test: `server/test/validation-isolation.test.js`

**Interfaces:**
- Produces `config.js`: `{ TEST_DB: 'LibraryDB_test', TEST_PORT: 4001, CLIENT_PORT: 5174, TEST_BASE: 'http://localhost:4001', TMP_DIR, RESULTS_DIR, MODEL_FULL: <TMP_DIR>/model-full.json, assertTestDb(name: string): void }`. `TMP_DIR = process.env.VALIDATION_TMP || path.join(os.tmpdir(), 'library-validation')`, `RESULTS_DIR = TMP_DIR/results`.
- Produces `setup-test-db.js`: `rewriteDbName(sql: string, name: string): string` (replaces whole-word `LibraryDB`), `async setupTestDb(): Promise<void>` (drop+create `LibraryDB_test`, apply `db/schema.sql` then `db/seed.sql` rewritten; root creds from `server/.env`; `multipleStatements: true`). CLI: `node scripts/validation/setup-test-db.js`.
- Produces `start-test-api.js`: `startTestApi({ modelPath = MODEL_FULL, env = {} }): Promise<{ child, stop(): Promise<void> }>` (spawns `node index.js` in `server/` with the env above, resolves when `POST /api/auth/login` as admin returns 200 on `TEST_BASE`, rejects with captured log after 15 s).
- Produces `prod-fingerprint.js`: `async fingerprint(): Promise<{counts: Record<'Users'|'Patrons'|'Books'|'BookCopies'|'Loans'|'Logs', number>, modelSha256: string|null}>` from live `LibraryDB` + `server/ml/artifacts/model.json`; CLI `snapshot` writes `TMP_DIR/prod-fingerprint.json`, `verify` diffs and exits 1 on any difference (prints the diff; a legitimately used live app can change counts, so a human judges).

- [ ] **Step 1: Write failing tests** in `validation-isolation.test.js`: `assertTestDb('LibraryDB')` throws and `assertTestDb('LibraryDB_test')` does not; `rewriteDbName("USE LibraryDB;\nCREATE DATABASE IF NOT EXISTS LibraryDB", 'LibraryDB_test')` contains no bare `LibraryDB` and keeps `LibraryDB_test`; it leaves `LibraryDB_test` unchanged when applied twice; spawning `node -e "console.log(require('./ml/model').MODEL_PATH)"` with `ML_MODEL_PATH=C:\tmp\x.json` prints that path, and without the env prints a path ending `artifacts\model.json`.
- [ ] **Step 2:** Run `node --test test/validation-isolation.test.js`. Expected: FAIL (modules missing).
- [ ] **Step 3:** Implement `config.js`, `rewriteDbName`, and in `model.js` `const MODEL_PATH = process.env.ML_MODEL_PATH ? path.resolve(process.env.ML_MODEL_PATH) : path.join(__dirname, 'artifacts', 'model.json');`. `setupTestDb` and `startTestApi` call `assertTestDb` on the target name before any write.
- [ ] **Step 4:** Run the test again. Expected: PASS. Then `node scripts/validation/prod-fingerprint.js snapshot` (writes the file) and `node scripts/validation/setup-test-db.js`; confirm with `node scripts/validation/prod-fingerprint.js verify` that it prints "unchanged" and exits 0.
- [ ] **Step 5: Commit** the spec, this plan, and the files above.

---

### Task 2: Formula modules with shared fixtures (Precision/Recall/MRR, LRR, paired t, Likert)

**Files:**
- Create: `server/scripts/validation/metrics.js`, `stats.js`, `fixtures/metrics.json`, `ml/test_metric_fixtures.py`
- Test: `server/test/validation-metrics.test.js`, `server/test/validation-stats.test.js`

**Interfaces:**
- Produces `metrics.js`: `precisionAtK(ranking: any[], relevant: Set, k): number` (hits in first k / k, denominator is always k), `recallAtK(...)` (0 when `relevant` empty), `reciprocalRankAtK(...)` (1/rank of first hit within first k, else 0), `sessionMetrics(ranking, relevant, ks=[3,5,10]): {[k]: {precision, recall, mrr}}`, `aggregate(sessions, ks=[3,5,10]): {precision:{[k]}, recall:{[k]}, mrr:{[k]}}` (empty input -> zeros), `band(metric: 'precision'|'recall'|'mrr', score): 'Optimal'|'Acceptable'|'Moderate'|'Poor'|'Unacceptable'` (score >= 0.70 Optimal, >= 0.50 Acceptable, >= 0.30 Moderate, else Poor; recall below 0.30 is `Unacceptable`). The thesis leaves gaps (0.695); the lower-bound rule above resolves them (my call, listed in the report).
- Produces `stats.js`: `mean(xs)`, `lrr(meanDecoupled, meanSingle): number` (percent), `lrrBand(pct): 'High'|'Moderate'|'Marginal'|'Negligible'` (>= 40, >= 20, >= 5, else), `studentTTwoTailedP(t, df): number` (regularized incomplete beta, no deps), `pairedTTest(first: number[], second: number[]): {n, meanDiff, sd, t, df, p}` (d = first - second, sd sample N-1), `weightedMean(freq: {1..5: number}): number`, `sampleSd(freq): number`, `likertBand(mean): {weight: 1..5, verbal, level}` (mean rounded to 2 dp first, then >= 4.21 / 3.41 / 2.61 / 1.81; levels Highest/High/Moderate/Low/Lowest Acceptance).
- `fixtures/metrics.json`: `{ sessions: [{name, ranking, relevant, expected: {"3":{precision,recall,mrr},"5":{...},"10":{...}}}], aggregate: {names: ["A","C","D"], expected: {precision:{...},recall:{...},mrr:{...}}} }`, shared by the JS and Python tests.

- [ ] **Step 1: Write the fixtures and failing tests.** Hand-computed sessions (ids are letters): **A** ranking `[a,b,c,d,e]`, relevant `{b,d,z}` -> K3 P=1/3 R=1/3 MRR=0.5; K5 P=0.4 R=2/3 MRR=0.5; K10 P=0.2 R=2/3 MRR=0.5. **C** ranking `[x,y,z]`, relevant `{a,b}` -> all zeros. **D** ranking `[r,a,b]`, relevant `{r}` -> K3 P=1/3 R=1 MRR=1; K5 P=0.2 R=1 MRR=1; K10 P=0.1 R=1 MRR=1. **E** ranking `[a,b,c,d,e]`, relevant `{e}` -> K3 all 0; K5 P=0.2 R=1 MRR=0.2; K10 P=0.1 R=1 MRR=0.2. **B** ranking `[a,b,c]`, relevant `{}` -> all zeros (no division error). Aggregate over A,C,D: P@3=0.2222, P@5=0.2, P@10=0.1, R@3=0.4444, R@5=R@10=0.5556, MRR=0.5 at every K (tolerance 1e-4). Band tests: 0.70 Optimal, 0.695 Acceptable, 0.50 Acceptable, 0.4999 Moderate, 0.30 Moderate, 0.2999 Poor (recall: `Unacceptable`). Stats tests: `lrrBand` 40->High, 39.95->Moderate, 20->Moderate, 19.95->Marginal, 5->Marginal, 4.99->Negligible; `lrr(200,100)===50`; `pairedTTest([10,12,9,11,13],[8,11,8,10,10])` -> n=5, meanDiff=1.6, t=4.0, df=4, p within 1e-9 of `0.016130089900092546` (scipy); `studentTTwoTailedP(2.0, 99)` within 1e-9 of `0.048239693372632945`, `(0, 99)` is `1`, `(10, 99)` < 1e-15; `weightedMean({5:1,4:2,3:0,2:0,1:0})` = 13/3 and `sampleSd` = 0.57735 (1e-5); N=50 `{5:20,4:18,3:8,2:3,1:1}` -> WM=4.06, SD=0.9982 (1e-4); `likertBand` 4.21->Highest, 4.204->High, 4.206->Highest, 3.41->High, 3.40->Moderate, 2.61->Moderate, 2.60->Low, 1.81->Low, 1.80->Lowest. Python `ml/test_metric_fixtures.py` loads the same JSON and asserts `evaluate._session_metrics(ranking, set(relevant), (3,5,10))` and `evaluate._aggregate` equal the expectations.
- [ ] **Step 2:** Run `node --test test/validation-metrics.test.js test/validation-stats.test.js` (FAIL) and `python -m pytest ../ml/test_metric_fixtures.py -q` (PASS only after fixtures exist; this checks `evaluate.py`).
- [ ] **Step 3:** Implement the signatures above. `studentTTwoTailedP`: `p = I_{df/(df+t^2)}(df/2, 1/2)` via continued-fraction incomplete beta.
- [ ] **Step 4:** Run all three. Expected: PASS. If `evaluate.py` fails a fixture, that is a defect: record it in `RESULTS_DIR/findings.json` (see Task 9) and apply the fix policy.
- [ ] **Step 5: Commit.**

---

### Task 3: Deterministic seed dataset + loader

**Files:**
- Create: `server/scripts/validation/seed-data.js`, `seed.js`
- Test: `server/test/validation-seed.test.js`

**Interfaces:**
- Consumes: `config.assertTestDb`, `setupTestDb`.
- Produces `seed-data.js`: `generateDataset({ seed = 20261202, books = 60, patrons = 300, lateJoiners = 40, loans = 5000, months = 12, now = Date.UTC(2026, 11, 2) } = {}): { books: {id,title,author,genre,classification}[], copies: {id,copyCode,bookId}[], patrons: {id,code,name,lateJoiner}[], loans: {id,patronId,copyId,bookId,checkoutAt: Date,dueAt: Date,returnAt: Date}[], cutoff: Date }`. Ids: books/copies/patrons start at 1001, loans at 1; `code = 'P-'+id`, `copyCode = 'B-COPY-'+id`. Mulberry32 PRNG from `seed`. 6 genres (Fiction, Filipiniana, Fantasy, Sci-Fi, Technology, History), authors with 1-3 titles, 2-3 copies per title, Zipf-style popularity. Each non-late patron has 1-2 favorite genres (75% of picks from them). `lateJoiners` have all loans after `cutoff` (= start + 85% of the span). All loans are closed: patron loans are sequential (no overlap), no overlapping intervals per copy, due = checkout + 7 days, return 1-14 days after checkout.
- Produces `seed.js`: `insertDataset(pool, ds): Promise<void>` (calls `assertTestDb` on `SELECT DATABASE()`, inserts explicit ids in chunks of 500 inside one transaction, all copies `Available`). CLI: `node scripts/validation/seed.js` = `setupTestDb()` + generate + insert + print counts.

- [ ] **Step 1: Write failing tests:** same seed -> deep-equal output, different seed -> different loans; counts equal the options (60 books, 300 patrons, 5000 loans, 150+ copies); no two loans on one copy overlap; no patron's loans overlap; every `lateJoiner` loan `checkoutAt > cutoff` and every late joiner has >= 1 loan; at least 200 non-late patrons have >= 3 loans; at least 95% of non-late loans fall in the patron's favorite genres plus 30% random (assert favorite-genre share between 0.6 and 0.9 so signal exists but is not trivial); `insertDataset` rejects with `/test database/` when `SELECT DATABASE()` is `LibraryDB` (stub pool).
- [ ] **Step 2:** `node --test test/validation-seed.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement generator and loader.
- [ ] **Step 4:** Test PASS; then run the CLI and verify with `SELECT COUNT(*)` through `node -e` that `LibraryDB_test` has 5000 loans and `LibraryDB` counts still match `prod-fingerprint verify`.
- [ ] **Step 5: Commit.**

---

### Task 4: Offline recommender effectiveness (P@K / R@K / MRR, cohorts, tri-hybrid)

**Files:**
- Create: `server/scripts/validation/effectiveness.js`, `eval-effectiveness.js`
- Test: `server/test/validation-effectiveness.test.js`

**Interfaces:**
- Consumes: `metrics.sessionMetrics/aggregate`, `generateDataset`, production `recommendWithModel` (`server/ml/model.js`), `recommend` (`server/ml/recommender.js`), `loadModel`, `ml/train.py`.
- Produces `effectiveness.js`:
  - `splitChronological(loans, ratio = 0.8): {train, test}` (stable sort by `checkoutAt`, cut at `Math.round(n*ratio)`).
  - `buildPopularity(loans): {[bookId]: number}`; `buildCoBorrow(trainLoans, scannedBookId, patronId): {[bookId]: number}` mirroring `features.js` SQL: for each other patron, `n1` = their loans of the scanned book; each of their loans `l2` adds `n1 - (l2.bookId === scanned ? 1 : 0)` to `l2.bookId`.
  - `relevantSets(heldOutBookIds, historyBooks, catalog): {strict: Set, thesis: Set}` (thesis = strict plus any catalog book sharing author or genre with a history book, same as `evaluate.py`).
  - `async trainModelFile(data, outPath): Promise<object|null>` (writes input JSON in `TMP_DIR`, runs `python ml/train.py --input .. --output outPath --real` with `cwd=ml/`, returns `loadModel(outPath)`; `--real` only makes the production loader accept it, the report still says synthetic).
  - `async evaluateEffectiveness({ data: {books, patrons, loans}, ratio = 0.8, ks = [3,5,10] }): Promise<{ meta: {trainLoans, testLoans, sessions: {all, returning, coldStart}}, results: {[cohort: 'all'|'returning'|'coldStart']: {[rule: 'strict'|'thesis']: {[ranker: 'deployed'|'trihybrid'|'popularity']: Aggregate}}} }>`. Rankers produce top-10: `deployed` = `recommendWithModel` with scannedBookId = latest train book (null for cold start), live `coBorrow`/`popularity` from train loans; `trihybrid` = `recommend(...)` alone; `popularity` = top train-popularity books not in history. Cold-start = patron with zero train loans but >= 1 test loan.
- Produces CLI `eval-effectiveness.js`: reads `LibraryDB_test` (patrons, books, loans via `buildTrainingData`), runs `evaluateEffectiveness`, runs `python evaluate.py --input <training.json> --real` (cwd `ml/`) and stores stdout, writes `RESULTS_DIR/effectiveness.json` and `effectiveness-evaluate-py.txt`, and also trains `MODEL_FULL` on all seeded loans (Tasks 5-8 serve that artifact, so run this CLI before them).

- [ ] **Step 1: Write failing tests:** `splitChronological` of 10 loans gives 8/2 and preserves tie order; `buildPopularity`/`buildCoBorrow` on a 4-loan fixture (hand-computed counts, including the double-borrow case) match; `relevantSets` thesis set contains a same-genre book and strict does not; `evaluateEffectiveness` with a stub `trainModelFile` on a small generated dataset (`patrons: 60, loans: 800, lateJoiners: 10`): `popularity` ranker ranks the globally most-borrowed unseen book first, `meta.sessions.coldStart >= 5`, every aggregate value is within [0,1] and finite, `results.all.thesis.deployed.precision[5] >= results.all.strict.deployed.precision[5]` (thesis relevance is a superset).
- [ ] **Step 2:** `node --test test/validation-effectiveness.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement. Python is only spawned by `trainModelFile` (stubbed in tests).
- [ ] **Step 4:** Test PASS. Then `node scripts/validation/eval-effectiveness.js` on the seeded DB; confirm the JSON has `coldStart` sessions >= 30 and that every number is finite. Record any NaN, crash, or deployed ranker scoring below the popularity baseline in `findings.json`.
- [ ] **Step 5: Commit.**

---

### Task 5: Serving checks against the real API (ML in the request path)

**Files:**
- Create: `server/scripts/validation/serving-check.js`
- Test: `server/test/validation-serving.test.js` (pure parts only)

**Interfaces:**
- Consumes: `startTestApi`, `trainModelFile`, `config`.
- Produces: `checkRecommendationShape(recs: any[], { catalogIds: Set, historyIds: Set, scannedId?: number }): string[]` (returns a list of violations: more than 5 items, duplicate ids, id not in catalog, id in history, scanned id present, missing `title`); `async runServingChecks({ base, token, data }): Promise<{name: string, ok: boolean, detail: string}[]>`; CLI `serving-check.js` (trains `MODEL_FULL` from the DB, starts the test API, runs checks, writes `RESULTS_DIR/serving.json`, stops the API).
- Checks `runServingChecks` performs: returning patron and cold-start patron via `GET /api/patrons/:code/recommendations` (200, shape clean, 5 items); checkout then return through `POST /api/circulation` returns `recommendations` that exclude the scanned book and history; cold-start recs equal the popularity baseline; API recs equal offline `recommendWithModel` output for the same inputs; edge codes `P-9999`, `' OR 1=1 --`, a 10,000-char code return 404/400 and never 500; a patron who borrowed every title returns `[]` without error; count recommended titles whose copies are all `Borrowed` and report it as an informational finding (thesis says "available titles"; code does not filter; behavior change needs user approval).

- [ ] **Step 1: Write failing tests** for `checkRecommendationShape` (one test per violation kind plus a clean list returning `[]`).
- [ ] **Step 2:** `node --test test/validation-serving.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement `checkRecommendationShape` and `runServingChecks`.
- [ ] **Step 4:** Test PASS. Run the CLI; every check ok. Any 500, NaN, or invalid id is a defect (fix policy).
- [ ] **Step 5: Commit.**

---

### Task 6: Latency benchmark (LRR + paired t-test)

**Files:**
- Create: `server/scripts/validation/bench-latency.js`
- Test: `server/test/validation-bench.test.js` (pure parts)

**Interfaces:**
- Consumes: `stats.mean/lrr/lrrBand/pairedTTest`, `startTestApi`.
- Produces: `summarizeTrials(decoupledMs: number[], singleMs: number[]): {n, meanDecoupled, meanSingle, lrr, band, t, df, p, significant: boolean}` (`significant = p < 0.05`); `async runBench({ base, token, trials = 100, warmup = 10 }): Promise<{summary, summaryWithoutSuggestions, perStepMeanMs}>`; CLI writes `RESULTS_DIR/latency.json`.
- Trial rules: each trial uses one (patron, copy) pair rotating over 20 patrons; arms alternate which goes first by trial parity; the timed region excludes the untimed `return` that resets the copy. **Single arm** = one `POST /api/circulation` checkout. **Decoupled arm** = sequential `GET /api/patrons` (patron check, find code client-side), `GET /api/catalog` (copy/book verification), `POST /api/circulation` (commit), `GET /api/patrons/:code/recommendations` (suggestions). `summaryWithoutSuggestions` repeats the stats dropping step 4 (the commit already computes recs, spec §4.4 limitation). Warm-up trials are discarded.

- [ ] **Step 1: Write failing tests:** `summarizeTrials([200,210,190,205,215],[100,110,90,105,115])` -> `meanDecoupled=204`, `meanSingle=104`, `lrr` within 1e-9 of `(100/204)*100`, `band==='High'`, `significant===true`; identical arrays -> `lrr===0`, `band==='Negligible'`, `p===1`, `significant===false` (no NaN).
- [ ] **Step 2:** `node --test test/validation-bench.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement `summarizeTrials` and `runBench`.
- [ ] **Step 4:** Test PASS. Run the CLI against the test API (n=100). Cross-check the t and p with `python -c "from scipy.stats import ttest_rel; import json; ..."` on the raw arrays stored in `latency.json` (store `rawDecoupledMs`/`rawSingleMs`); values agree to 1e-6.
- [ ] **Step 5: Commit.**

---

### Task 7: Concurrency harness (races, mixed workload, model swap, invariants)

**Files:**
- Create: `server/scripts/validation/load.js`, `run-load.js`
- Test: `server/test/validation-load.test.js` (pure parts)

**Interfaces:**
- Consumes: `startTestApi`, `getPool` (pointed at test DB via env), `shared/policy.json`.
- Produces `load.js`:
  - `classify(status: number, body: object|null): 'ok'|'business-reject'|'rate-limited'|'backpressure'|'defect'` (2xx ok; 400/401/404 business-reject; 429 rate-limited; 503 with `error` `server busy, try again` backpressure; everything else including status 0 and 500 defect).
  - `percentile(sortedAsc: number[], p: number): number` (nearest-rank).
  - `async checkInvariants(pool, { borrowLimit }): Promise<{staleBorrowed, staleAvailable, duplicateOpenLoans, overLimit}>` (arrays, same SQL as `scripts/reconcile.js` plus duplicates/over-limit; clean = all empty).
  - `async sameCopyRace({ base, token, patronCodes, copyCode }): Promise<{successes, outcomes}>` (all patrons check out one copy simultaneously; expect `successes === 1`, others rejected with `copy already borrowed`).
  - `async limitRace({ base, token, patronCode, copyCodes }): Promise<{successes, outcomes}>` (expect `successes === 3`).
  - `async mixedWorkload({ base, token, vus, durationMs, patronCodes, copyCodes }): Promise<{perEndpoint: {[name]: {count, byClass, p50, p95, p99}}, successes: {checkout, return}}>` (mix: checkout/return cycles on distinct copies, `GET /api/patrons/:code/recommendations`, `GET /api/catalog/public`, `GET /api/catalog`, `GET /api/loans`; one shared staff token).
  - `async loginStorm({ base, n }): Promise<{byStatus}>` (expect statuses only in {200, 429}; when `n > 60` at least one 429 with `Retry-After`).
  - `async modelSwap({ base, token, modelPath, goodArtifactPath, durationMs, patronCodes }): Promise<{defects: number}>` (during a mixed run: replace `modelPath` atomically with the good artifact, then write truncated JSON, then a `synthetic: true` artifact, then restore; recommendations must stay valid lists and `defects === 0`).
- Produces `run-load.js`: CLI `node scripts/validation/run-load.js --vus 10|50|100`, which starts the test API, runs all scenarios, runs `checkInvariants`, compares `Logs` rows added with `successes`, writes `RESULTS_DIR/load-<vus>.json`, stops the API.

- [ ] **Step 1: Write failing tests:** `classify` table (200 ok; 400 `{error:'copy already borrowed'}` business-reject; 429 rate-limited; 503 `server busy, try again` backpressure; 503 with another message defect; 500 defect; 0 defect); `percentile([1,2,3,4,5], 50)===3`, `percentile([1,2,3,4,5],95)===5`; `checkInvariants` with a stub pool returning rows flags each category independently and returns all-empty arrays for a clean stub.
- [ ] **Step 2:** `node --test test/validation-load.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement. Use only built-in `fetch`; each VU is an async loop; never log in per VU (review focus 2).
- [ ] **Step 4:** Test PASS. Run `run-load.js --vus 10`, then `--vus 50`, then `--vus 100`. Pass criteria: race outcomes exact; invariants clean; `Logs` delta equals successes; zero `defect` class results; `backpressure`/`rate-limited` are reported counts, not failures. Any defect goes to `findings.json`, then apply the fix policy before moving on.
- [ ] **Step 5: Commit.**

---

### Task 8: Browser multi-tab run (staff + kiosk) under load

**Files:**
- Modify: none (procedure), results appended to `RESULTS_DIR/findings.json` and `RESULTS_DIR/browser.json`

- [ ] **Step 1:** Load the `browser` skill. Start the test API (`startTestApi`) and the test client: `$env:VITE_API_URL='http://localhost:4001'; npx vite --port 5174` in `client/` (background).
- [ ] **Step 2:** Open ~5 tabs: staff `admin` (demo admin button) on `/desk` and `/catalog`, `staff1` (demo staff button) on `/loans`, and 3 kiosk tabs on `/lookup` (look up seeded codes `P-1001`, `P-1002`, a late joiner, and an unknown code). Record per-tab console errors and failed network requests before load.
- [ ] **Step 3:** Run `node scripts/validation/run-load.js --vus 50` in the background; while it runs, repeat lookups, filter the catalog, open the "For you" filter, toggle theme, reload tabs, and sign out/in on one staff tab. After it ends, read console + network logs for every tab.
- [ ] **Step 4:** Write `RESULTS_DIR/browser.json` = `{tabs: [{role, url, consoleErrors: string[], failedRequests: string[]}]}`. Expected: no console errors; 429/503 responses must show a friendly UI message, never a blank page. Anything else is a finding (fix policy). Stop the vite server and test API.
- [ ] **Step 5: Commit** any fixes with their regression tests (explicit paths).

---

### Task 9: Report builder

**Files:**
- Create: `server/scripts/validation/report.js`
- Test: `server/test/validation-report.test.js`
- Output: `docs/superpowers/reports/2026-12-02-thesis-validation-report.md`

**Interfaces:**
- Consumes: JSON files in `RESULTS_DIR`: `effectiveness.json`, `effectiveness-evaluate-py.txt`, `serving.json`, `latency.json`, `load-10.json`, `load-50.json`, `load-100.json`, `browser.json`, and `findings.json` (`{id, severity: 'critical'|'high'|'medium'|'low'|'info', area, title, repro, status: 'fixed'|'open'|'needs-decision'}[]`).
- Produces: `renderReport(results): string`. The Markdown starts with the synthetic banner; has sections Formula verification (links to the passing tests), Effectiveness (one table per cohort x rule: rows ranker, columns P/R/MRR @3/5/10 with `band()` labels), Efficiency (n, means, LRR, band, t, df, p, sensitivity, limitations), Likert verification, Serving checks, Concurrency (per VU level: race results, per-endpoint p50/p95/p99, class counts, invariants), Browser, Findings, and "Calls I made" (band gap rule, Likert rounding, `ML_MODEL_PATH`). CLI `node scripts/validation/report.js` writes the file. Missing result files render as "not run", never crash.

- [ ] **Step 1: Write failing tests:** `renderReport({})` starts with `SYNTHETIC DATA - NOT THESIS RESULTS` and contains "not run" for every section; with a minimal `effectiveness` fixture the table includes the label `Optimal` for a 0.8 precision and `Poor` for 0.1; findings are listed with their severity and status.
- [ ] **Step 2:** `node --test test/validation-report.test.js`. Expected: FAIL.
- [ ] **Step 3:** Implement `renderReport` and the CLI.
- [ ] **Step 4:** Test PASS; run the CLI after Tasks 4-8 and read the generated report end to end.
- [ ] **Step 5: Commit** the report builder and the generated report.

---

### Task 10: Defect triage loop + final verification

**Files:** whatever each defect requires; tests in `server/test/` named for the defect.

- [ ] **Step 1:** For each `open` finding, load `systematic-debugging`; reproduce, find the root cause, write a failing regression test, fix, re-run the scenario that found it. Unambiguous bugs (double-lend, 500s, NaN scores, crashes, console errors) are fixed. Behavior changes (for example availability-filtered recommendations, pool sizing, rate-limit values) stay `needs-decision` and go to the user.
- [ ] **Step 2:** Re-run the full sequence: `node --test test/validation-*.test.js`, `python -m pytest ../ml -q`, Tasks 4-7 CLIs, then `node scripts/validation/report.js`.
- [ ] **Step 3:** `node scripts/validation/prod-fingerprint.js verify`. Expected: unchanged `LibraryDB` row counts and `model.json` hash (or an explained diff).
- [ ] **Step 4:** Run `verification-before-completion` before reporting. Present the report path, the finding counts by severity/status, and the `needs-decision` list to the user.
- [ ] **Step 5: Commit** fixes and the final report.
