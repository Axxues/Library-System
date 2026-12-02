# Thesis Chapter 2 Validation + Concurrency Test Design
Date: 2026-12-02 | Size: project | Status: approved

## 1. Intent
Before design work resumes, prove the system does what thesis Chapter 2 ("Data
Analysis") says it does: the formulas are implemented correctly, the numbers the
system produces fall into the thesis interpretation bands for the right reasons,
and the system stays correct (no bugs, console errors or ML errors) with many
concurrent users. The output is evidence and a findings list, not a redesign.

## 2. Goals / non-goals / anti-goals
Goals
- Verify Precision@K, Recall@K, MRR (K = 3, 5, 10), Latency Reduction Rate (LRR),
  paired-samples t-test (n = 100, df = 99, alpha = 0.05), Likert weighted mean and
  sample SD (N-1), and the interpretation scales (precision/recall/MRR bands, LRR
  bands, 5-point Likert scale).
- Exercise the recommender on a large seeded dataset, incl. cold-start patrons.
- Run 10 / 50 / 100 concurrent virtual users plus ~5 real browser tabs and report
  every error: HTTP 5xx, DB/pool errors, invariant violations, ML errors, console
  errors.

Non-goals: rollback/atomicity fault injection (not selected), changing the
recommender architecture, UI redesign, producing real thesis results.

Anti-goals (failure even if scripts pass)
- Any change to the real `LibraryDB` rows, demo accounts, or the production
  `server/ml/artifacts/model.json`.
- Presenting synthetic-data metrics as thesis results. Reports carry the same
  "SYNTHETIC DATA - NOT THESIS RESULTS" banner `ml/evaluate.py` already uses.
- Trusting `evaluate.py` blindly: its formulas must be checked independently.

## 3. Approaches considered (user choices recorded)
- Data location: isolated `LibraryDB_test` + second API instance (chosen) vs
  snapshot/restore on live DB vs permanent seeding.
- Recommender: test deployed ALS as-is and add a standalone tri-hybrid ranker
  (chosen) vs ALS only vs rewrite engine to match thesis.
- Latency baseline: test-harness "decoupled" flow (chosen) vs new server endpoints
  vs single-pipeline-only.
- Concurrency: Node API load + browser tabs (chosen) vs either alone.

## 4. Design
### 4.1 Isolated environment
- Create `LibraryDB_test` from `db/schema.sql` + migrations + base seed.
- Test API on `:4001` via env overrides (dotenv does not override set vars):
  `DB_NAME=LibraryDB_test PORT=4001 ML_AUTO_TRAIN=0`.
- Test client on `:5174` with `VITE_API_URL=http://localhost:4001` for browser tabs.
- Builder's call: add an optional `ML_MODEL_PATH` env var in `server/ml/model.js`
  (default unchanged) so the test instance trains/serves its own artifact. This is
  the only production-code change in the plan; without it the run must back up and
  restore `model.json`.
- End of run: confirm `LibraryDB` row counts and `model.json` hash are unchanged.

### 4.2 Seed data (deterministic, seeded PRNG)
~60 titles, 2-3 copies each, multiple authors/genres (incl. Filipiniana); ~300
patrons; ~5,000 loans over 12 months with genre-affinity clusters and long-tail
popularity so there is real signal; a cohort of patrons with zero history for
cold-start. Seed via SQL through the app's own tables; loans carry realistic
checkout/return timestamps. Exported with `export-training-data.js`-compatible
JSON for `ml/train.py` and `ml/evaluate.py`.

### 4.3 Recommender effectiveness
1. Formula verification: hand-computed fixtures (known ranking + ground truth ->
   known P/R/MRR) incl. edges: no relevant item (MRR 0), K larger than list, empty
   ground truth, ties. Run against `evaluate.py` functions and an independent
   implementation.
2. Full run: chronological 80/20 split, ALS vs popularity vs heuristic vs a new
   `tri_hybrid` ranker (author +3, genre +2, co-borrow count, popularity cap 5 x
   0.5, mirroring `server/ml/recommender.js`; parity test Node vs Python on a
   fixture). Both "strict" and "thesis" (metadata) relevance. Report returning vs
   cold-start cohorts separately.
3. Map every score to the thesis bands (0.70 / 0.50 / 0.30).
4. Serving checks via the real API: recommendations exclude history and the scanned
   book, ids exist, no NaN, top 3-5 returned, cold-start patron gets popularity.
   Flag (do not silently change): thesis says "available titles", code does not
   filter by availability.

### 4.4 Efficiency (LRR + paired t-test)
Harness, 100 paired trials, alternating arm order, warm-up discarded, same
localhost conditions. Single arm: one `POST /api/circulation`. Decoupled arm:
sequential patron check, copy/book verification, commit, suggestions request,
built from existing endpoints. Compute mean, LRR = (Tdec - Tsingle)/Tdec x 100,
paired t = d / (sd / sqrt(n)), two-tailed p at df 99; cross-check against scipy.
Known limitation (documented in report): the commit endpoint always computes
recommendations, so the decoupled arm pays for them twice; a sensitivity figure
excluding the extra suggestions call is reported alongside.

### 4.5 Likert statistics
Script verifies WM = sum(f*x)/N, SD with N-1, for N = 3 and N = 50 fixtures, and
all scale boundaries (1.80/1.81, 2.60/2.61, 3.40/3.41, 4.20/4.21). Expected
observation: the thesis intervals leave gaps (e.g. 4.205) - report, do not fix.

### 4.6 Concurrency
Node script (built-in `fetch`, no new deps), 10 / 50 / 100 virtual users.
- Race 1: N users check out the same copy -> exactly one success.
- Race 2: one patron, many copies -> exactly `borrowLimit` successes.
- Mixed workload: checkout/return cycles on distinct copies, kiosk lookups, public
  catalog reads, logins, staff catalog/loans reads.
- Mid-run model hot-reload (swap the artifact under load).
- Invariants after each run: `db:reconcile` clean, no copy Borrowed without an open
  loan (and vice versa), no duplicate open loan per copy, `Logs` rows = successes.
- Classify every non-2xx: expected rejections (429 rate limit, 400 business rule)
  vs defects (5xx, pool queue overflow from `queueLimit: 20`, timeouts). Record
  p50/p95/p99 latency.
- Browser: ~5 tabs (admin, staff1, 3 kiosk) driven with the browser tool while the
  50-user load runs; collect console errors and failed network requests.

### 4.7 Reporting
`docs/superpowers/reports/2026-12-02-thesis-validation-report.md`: tables per
metric with thesis band, pass/fail for each formula check, concurrency results, a
findings list with severity, repro steps, and fix status. Scripts live in
`server/scripts/validation/` and are not part of `npm test`.

## 5. Constraints
Windows, XAMPP MySQL, Python 3.12 (needs `implicit`, `scipy` from
`ml/requirements.txt`), in-process rate limiters (login failure throttle, kiosk
limiter) will produce 429s under load; they are expected behavior, not defects.

## 6. Left to the builder
Exact seed sizes/seeds, virtual-user timing, tolerance for float comparisons,
report layout.

## 7. Decided
Fix policy (user): fix unambiguous bugs with a regression test and list them in the
report; bring anything that changes intended behavior (e.g. availability-filtered
recommendations) to the user before changing it. Design approved 2026-12-02;
rollback/atomicity fault injection stays out of scope.
