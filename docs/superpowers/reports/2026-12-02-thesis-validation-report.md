SYNTHETIC DATA - NOT THESIS RESULTS (pipeline verification only)

# Thesis Chapter 2 Validation Report

## Formula verification
Precision@K, Recall@K and MRR are implemented in `server/scripts/validation/metrics.js` and checked against hand-computed fixtures (`fixtures/metrics.json`) that `ml/evaluate.py` is also checked against (`ml/test_metric_fixtures.py`). LRR, the paired t-test (p-values pinned to scipy at df 4 and df 99), Likert weighted mean, sample SD (N-1) and all scale boundaries are in `stats.js` (`server/test/validation-*.test.js`).

## Effectiveness
Chronological 80/20 split: 4000 train / 1000 test loans; sessions: all 300, returning 260, cold-start 40.

### all / strict held-out relevance (primary)

| Ranker | P@3 | P@5 | P@10 | R@3 | R@5 | R@10 | MRR@3 | MRR@5 | MRR@10 |
|---|---|---|---|---|---|---|---|---|---|
| deployed | 0.111 (Poor) | 0.094 (Poor) | 0.066 (Poor) | 0.123 (Unacceptable) | 0.171 (Unacceptable) | 0.225 (Unacceptable) | 0.191 (Poor) | 0.212 (Poor) | 0.228 (Poor) |
| trihybrid | 0.114 (Poor) | 0.094 (Poor) | 0.068 (Poor) | 0.126 (Unacceptable) | 0.175 (Unacceptable) | 0.241 (Unacceptable) | 0.205 (Poor) | 0.227 (Poor) | 0.244 (Poor) |
| popularity | 0.052 (Poor) | 0.049 (Poor) | 0.049 (Poor) | 0.050 (Unacceptable) | 0.076 (Unacceptable) | 0.149 (Unacceptable) | 0.091 (Poor) | 0.106 (Poor) | 0.127 (Poor) |

### all / thesis metadata-affinity relevance (comparison only: any book sharing an author or genre with the history counts, so scores are inflated)

| Ranker | P@3 | P@5 | P@10 | R@3 | R@5 | R@10 | MRR@3 | MRR@5 | MRR@10 |
|---|---|---|---|---|---|---|---|---|---|
| deployed | 0.860 (Optimal) | 0.807 (Optimal) | 0.711 (Optimal) | 0.082 (Unacceptable) | 0.124 (Unacceptable) | 0.215 (Unacceptable) | 0.903 (Optimal) | 0.909 (Optimal) | 0.915 (Optimal) |
| trihybrid | 0.846 (Optimal) | 0.781 (Optimal) | 0.655 (Acceptable) | 0.080 (Unacceptable) | 0.121 (Unacceptable) | 0.199 (Unacceptable) | 0.889 (Optimal) | 0.896 (Optimal) | 0.902 (Optimal) |
| popularity | 0.419 (Moderate) | 0.459 (Moderate) | 0.484 (Moderate) | 0.040 (Unacceptable) | 0.069 (Unacceptable) | 0.144 (Unacceptable) | 0.553 (Acceptable) | 0.584 (Acceptable) | 0.592 (Acceptable) |

### returning / strict held-out relevance (primary)

| Ranker | P@3 | P@5 | P@10 | R@3 | R@5 | R@10 | MRR@3 | MRR@5 | MRR@10 |
|---|---|---|---|---|---|---|---|---|---|
| deployed | 0.100 (Poor) | 0.083 (Poor) | 0.052 (Poor) | 0.129 (Unacceptable) | 0.178 (Unacceptable) | 0.222 (Unacceptable) | 0.176 (Poor) | 0.195 (Poor) | 0.205 (Poor) |
| trihybrid | 0.104 (Poor) | 0.083 (Poor) | 0.054 (Poor) | 0.132 (Unacceptable) | 0.183 (Unacceptable) | 0.241 (Unacceptable) | 0.192 (Poor) | 0.212 (Poor) | 0.225 (Poor) |
| popularity | 0.032 (Poor) | 0.031 (Poor) | 0.031 (Poor) | 0.045 (Unacceptable) | 0.069 (Unacceptable) | 0.135 (Unacceptable) | 0.060 (Poor) | 0.072 (Poor) | 0.090 (Poor) |

### returning / thesis metadata-affinity relevance (comparison only: any book sharing an author or genre with the history counts, so scores are inflated)

| Ranker | P@3 | P@5 | P@10 | R@3 | R@5 | R@10 | MRR@3 | MRR@5 | MRR@10 |
|---|---|---|---|---|---|---|---|---|---|
| deployed | 0.964 (Optimal) | 0.905 (Optimal) | 0.795 (Optimal) | 0.081 (Unacceptable) | 0.125 (Unacceptable) | 0.211 (Unacceptable) | 0.998 (Optimal) | 0.998 (Optimal) | 0.998 (Optimal) |
| trihybrid | 0.947 (Optimal) | 0.876 (Optimal) | 0.730 (Optimal) | 0.080 (Unacceptable) | 0.121 (Unacceptable) | 0.193 (Unacceptable) | 0.982 (Optimal) | 0.984 (Optimal) | 0.984 (Optimal) |
| popularity | 0.455 (Moderate) | 0.504 (Acceptable) | 0.534 (Acceptable) | 0.033 (Unacceptable) | 0.061 (Unacceptable) | 0.129 (Unacceptable) | 0.594 (Acceptable) | 0.624 (Acceptable) | 0.626 (Acceptable) |

### coldStart / strict held-out relevance (primary)

| Ranker | P@3 | P@5 | P@10 | R@3 | R@5 | R@10 | MRR@3 | MRR@5 | MRR@10 |
|---|---|---|---|---|---|---|---|---|---|
| deployed | 0.183 (Poor) | 0.165 (Poor) | 0.162 (Poor) | 0.084 (Unacceptable) | 0.123 (Unacceptable) | 0.241 (Unacceptable) | 0.287 (Poor) | 0.328 (Moderate) | 0.372 (Moderate) |
| trihybrid | 0.183 (Poor) | 0.165 (Poor) | 0.162 (Poor) | 0.084 (Unacceptable) | 0.123 (Unacceptable) | 0.241 (Unacceptable) | 0.287 (Poor) | 0.328 (Moderate) | 0.372 (Moderate) |
| popularity | 0.183 (Poor) | 0.165 (Poor) | 0.162 (Poor) | 0.084 (Unacceptable) | 0.123 (Unacceptable) | 0.241 (Unacceptable) | 0.287 (Poor) | 0.328 (Moderate) | 0.372 (Moderate) |

### coldStart / thesis metadata-affinity relevance (comparison only: any book sharing an author or genre with the history counts, so scores are inflated)

| Ranker | P@3 | P@5 | P@10 | R@3 | R@5 | R@10 | MRR@3 | MRR@5 | MRR@10 |
|---|---|---|---|---|---|---|---|---|---|
| deployed | 0.183 (Poor) | 0.165 (Poor) | 0.162 (Poor) | 0.084 (Unacceptable) | 0.123 (Unacceptable) | 0.241 (Unacceptable) | 0.287 (Poor) | 0.328 (Moderate) | 0.372 (Moderate) |
| trihybrid | 0.183 (Poor) | 0.165 (Poor) | 0.162 (Poor) | 0.084 (Unacceptable) | 0.123 (Unacceptable) | 0.241 (Unacceptable) | 0.287 (Poor) | 0.328 (Moderate) | 0.372 (Moderate) |
| popularity | 0.183 (Poor) | 0.165 (Poor) | 0.162 (Poor) | 0.084 (Unacceptable) | 0.123 (Unacceptable) | 0.241 (Unacceptable) | 0.287 (Poor) | 0.328 (Moderate) | 0.372 (Moderate) |

## Efficiency
| Variant | n | mean decoupled (ms) | mean single (ms) | LRR | t | df | p | verdict (alpha 0.05) |
|---|---|---|---|---|---|---|---|---|
| as built (4 requests vs 1) | 100 | 84.68 | 33.71 | 60.19% (High) | 15.690 | 99 | 1.334e-28 | significant |
| excluding the suggestions request | 100 | 59.96 | 33.71 | 43.78% (High) | 8.308 | 99 | 5.217e-13 | significant |

Mean per-step time (ms): patron check 13.71, book verification 10.19, commit 36.06, suggestions 24.72.

Limitations: the decoupled arm is built from existing endpoints. The only lookup endpoints return full patron and catalog lists, which inflates the decoupled arm, and the commit endpoint always computes recommendations, so suggestions are computed twice. Both effects favour the single pipeline; the second row removes the double computation. Timings were taken on a shared development machine and are indicative.

## Serving checks
| Check | Result | Detail |
|---|---|---|
| returning patron: 200, 5 clean recommendations | PASS | P-1033: 1047,1046,1043,1018,1019 |
| returning patron: API equals offline deployed ranker | PASS | api=1047,1046,1043,1018,1019 offline=1047,1046,1043,1018,1019 |
| cold-start patron: popularity-driven list equals offline | PASS | api=1009,1015,1029,1035,1053 offline=1009,1015,1029,1035,1053 |
| edge: unknown code is rejected cleanly | PASS | status 404 |
| edge: SQL-ish code is rejected cleanly | PASS | status 404 |
| edge: 10,000-char code is rejected cleanly | PASS | status 404 |
| edge: patron who borrowed every title gets an empty list | PASS | status 200 recs=0 |
| checkout returns clean recommendations excluding scanned book and history | PASS | B-COPY-003 -> 1047,1043,1018,1019,1055 |
| return succeeds and restores the copy | PASS | status 200 |
| INFO: recommended title with every copy borrowed is still recommended | INFO | book 1047: all 3/3 copies borrowed, still recommended = true (thesis says "available titles"; behavior change needs user approval) |

## Concurrency
### 10 concurrent users (20s mixed workload)

- Same-copy race: 1 success(es) (expected 1). Borrow-limit race: 3 (expected 3).
- Invariants: clean. Logs added 3726 vs 3726 successful circulations.
- Login storm (80 requests): {"200":58,"429":22}. Model-file swap under load: {"ok":564}.
- Defects (5xx other than 503, unexpected 4xx, invalid recommendations): 0. This is not a capacity verdict: see the success and shed columns below.
- Model-swap probe: good artifact stable = true, fallback observed for bad artifacts = true.
- Client retries on 503 during the run: 0; open loans afterwards: 0.

| Endpoint | requests | success | shed (503) | outcomes | p50 ok ms | p95 ok ms | p99 ok ms |
|---|---|---|---|---|---|---|---|
| checkout | 1039 | 100.0% | 0.0% | ok: 1039 | 45.12 | 264.74 | 514.00 |
| return | 1295 | 100.0% | 0.0% | ok: 1295 | 33.72 | 212.29 | 353.97 |
| hot-patron | 122 | 100.0% | 0.0% | ok: 122 | 49.35 | 231.89 | 309.63 |
| hot-copy | 134 | 100.0% | 0.0% | ok: 134 | 40.00 | 283.49 | 476.01 |
| kiosk-recs | 256 | 44.1% | 0.0% | ok: 113, rate-limited: 143 | 24.61 | 256.75 | 278.79 |
| catalog-public | 512 | 100.0% | 0.0% | ok: 512 | 4.32 | 11.39 | 16.84 |
| catalog | 256 | 100.0% | 0.0% | ok: 256 | 5.03 | 11.60 | 19.73 |
| loans | 256 | 100.0% | 0.0% | ok: 256 | 33.97 | 43.45 | 49.12 |

### 50 concurrent users (20s mixed workload)

- Same-copy race: 1 success(es) (expected 1). Borrow-limit race: 3 (expected 3).
- Invariants: clean. Logs added 6164 vs 6164 successful circulations.
- Login storm (80 requests): {"200":58,"429":22}. Model-file swap under load: {"ok":980}.
- Defects (5xx other than 503, unexpected 4xx, invalid recommendations): 0. This is not a capacity verdict: see the success and shed columns below.
- Model-swap probe: good artifact stable = true, fallback observed for bad artifacts = true.
- Client retries on 503 during the run: 0; open loans afterwards: 0.

| Endpoint | requests | success | shed (503) | outcomes | p50 ok ms | p95 ok ms | p99 ok ms |
|---|---|---|---|---|---|---|---|
| checkout | 1750 | 100.0% | 0.0% | ok: 1750 | 161.52 | 356.62 | 502.51 |
| return | 2098 | 100.0% | 0.0% | ok: 2098 | 170.74 | 467.39 | 644.30 |
| hot-copy | 217 | 70.0% | 0.0% | ok: 152, business-reject: 65 | 169.02 | 503.35 | 662.78 |
| hot-patron | 207 | 94.7% | 0.0% | ok: 196, business-reject: 11 | 208.86 | 527.68 | 992.69 |
| kiosk-recs | 419 | 27.0% | 0.0% | ok: 113, rate-limited: 306 | 71.51 | 108.51 | 122.96 |
| catalog-public | 835 | 100.0% | 0.0% | ok: 835 | 48.42 | 76.46 | 92.84 |
| catalog | 416 | 100.0% | 0.0% | ok: 416 | 89.05 | 130.86 | 163.61 |
| loans | 415 | 100.0% | 0.0% | ok: 415 | 121.20 | 165.71 | 185.92 |

### 100 concurrent users (20s mixed workload)

- Same-copy race: 1 success(es) (expected 1). Borrow-limit race: 3 (expected 3).
- Invariants: clean. Logs added 6784 vs 6784 successful circulations.
- Login storm (80 requests): {"200":58,"429":22}. Model-file swap under load: {"ok":1185}.
- Defects (5xx other than 503, unexpected 4xx, invalid recommendations): 0. This is not a capacity verdict: see the success and shed columns below.
- Model-swap probe: good artifact stable = true, fallback observed for bad artifacts = true.
- Client retries on 503 during the run: 0; open loans afterwards: 0.

| Endpoint | requests | success | shed (503) | outcomes | p50 ok ms | p95 ok ms | p99 ok ms |
|---|---|---|---|---|---|---|---|
| checkout | 1950 | 100.0% | 0.0% | ok: 1950 | 323.71 | 501.18 | 610.33 |
| return | 2203 | 100.0% | 0.0% | ok: 2203 | 347.45 | 578.51 | 761.81 |
| hot-patron | 227 | 71.8% | 0.0% | ok: 163, business-reject: 64 | 434.38 | 689.51 | 863.50 |
| hot-copy | 243 | 37.0% | 0.0% | ok: 90, business-reject: 153 | 335.05 | 511.18 | 1222.00 |
| kiosk-recs | 453 | 24.9% | 0.0% | ok: 113, rate-limited: 340 | 139.71 | 240.17 | 323.33 |
| catalog-public | 905 | 100.0% | 0.0% | ok: 905 | 127.22 | 181.77 | 233.69 |
| catalog | 446 | 100.0% | 0.0% | ok: 446 | 261.01 | 311.17 | 334.65 |
| loans | 438 | 100.0% | 0.0% | ok: 438 | 297.06 | 353.93 | 394.13 |

## Browser
| Tab | URL | Console errors | Failed requests |
|---|---|---|---|
| staff admin /desk (reloaded during 50-user load) | http://localhost:5180/desk | Failed to load resource: 503 x4 (during load; recovered after, shows 65 titles / 500 volume) | 503 /api/... x4 during load |
| staff /catalog | http://localhost:5180/catalog | none | none |
| staff /loans (reloaded during load) | http://localhost:5180/loans | Failed to load resource: 503 x6 (during load; recovered after) | 503 /api/loans x6 during load |
| kiosk /lookup (1) P-1033 | http://[::1]:5180/lookup | 429 Too Many Requests (kiosk limiter 120/min exhausted by load; UI showed "too many lookups"; lookup worked after the window: 5 recommended, "For you (5)") | 429 /api/patrons/P-1033/recommendations |
| kiosk /public-books | http://[::1]:5180/public-books | none | none |
| kiosk /lookup (2) P-0001 | http://[::1]:5180/lookup | 429 Too Many Requests during load; friendly "too many lookups" banner | 429 /api/patrons/P-0001/recommendations |

## Findings
| ID | Severity | Area | Title | Status |
|---|---|---|---|---|
| F-01 | medium | effectiveness | Thesis 'metadata' relevance rule is almost trivially satisfied | fixed |
| F-02 | info | effectiveness | Strict precision/recall fall in the thesis Poor/Unacceptable bands on the synthetic set | open |
| F-03 | info | effectiveness | Cold-start sessions are identical for all rankers (popularity fallback) | fixed |
| F-04 | low | seed | Chronological 80/20 split initially left no cold-start patrons | fixed |
| F-05 | medium | serving | Recommendations include titles with no copy on the shelf | fixed |
| F-06 | high | concurrency | Auth middleware answered 401 "login required" when the DB pool queue was full, signing staff out under load | fixed |
| F-07 | medium | concurrency | Kiosk recommendations and public catalog returned 500 instead of 503 when the pool queue was full | fixed |
| F-08 | high | capacity | Most requests get 503 "server busy" at 50-100 concurrent users (68-74% at 50, 85-88% at 100) | fixed |
| F-09 | low | capacity | Per-IP rate limits (login 60/min, kiosk lookup 120/min) are shared by everyone behind one address | accepted |
| F-10 | medium | ui | Dashboard and loans page show silent empty/inconsistent state when the API answers 503 | fixed |
| F-11 | high | scale | Desk KPIs and the Loans page silently truncate at 500 loans | fixed |
| F-12 | medium | input-validation | Malformed input produced 500s | fixed |
| F-13 | medium | error-handling | POST /api/circulation reported unexpected server errors as 400 | fixed |
| F-14 | high | authorization | POST /api/catalog no longer requires the admin role in the working tree | accepted |
| F-15 | high | concurrency | Database deadlock between a return and a checkout for the same patron left copies stuck as Borrowed | fixed |

**F-01** node scripts/validation/eval-effectiveness.js: returning patrons P@5 = 0.905 (thesis rule) vs 0.083 (strict held-out rule). A suggestion is 'relevant' if it shares author/genre with ANY history book, so with 6 genres most of the catalog is relevant. The thesis Optimal band (>=0.70) is reached without real predictive power; report both rules. DECISION (2026-12-03): report both rules, strict held-out is primary and the metadata rule is labelled comparison-only (report.js; regression in validation-report.test.js). Worth raising with the adviser.

**F-02** Returning patrons strict P@5=0.083, R@5=0.178, MRR@5=0.195 (deployed). ALS-only ml (evaluate.py) is not better than popularity or the heuristic (paired t-test p>0.05). Synthetic data only; real library data is needed for thesis numbers.

**F-03** coldStart cohort: deployed = trihybrid = popularity on every metric, as designed (all-zero ALS vector falls back to baseline with no scanned book).

**F-04** Seed generator placed late joiners by time (85% of timeline) but the split is by count; fixed so late joiners start after the 80% loan-count mark. Regression covered by validation-effectiveness test (coldStart >= 5).

**F-05** serving-check: patron P-1033 top recommendation (book 1047) stays recommended after all 3 of its copies are borrowed. Thesis (p.20) says the top 3-5 AVAILABLE titles go on the receipt; buildRecs() in server/ml/features.js does not filter by availability. DECISION (2026-12-03): recommendations now skip titles with no available copy and are back-filled (server/ml/features.js; server/test/recs-availability.test.js).

**F-06** run-load --vus 50 (before fix): ~1,800 checkouts and ~350 catalog/loan reads returned 401; client api() clears the token and redirects to /login on 401. Cause: server/middleware/auth.js caught every error (including ER_POOL_QUEUE_LIMIT) as a bad login. Fixed: pool-busy -> 503 "server busy", other DB errors -> 500; bad token still 401. Regression: server/test/pool-busy.test.js.

**F-07** run-load --vus 50 (before fix): GET /api/patrons/:code/recommendations -> 500 "request failed"; GET /api/catalog/public -> 500 "could not load catalog" (723 of ~1,050). Fixed with shared isPoolBusy() in server/errors.js -> 503. Regression: server/test/pool-busy.test.js.

**F-08** Final run, mixed workload with hot copies/patrons: at 50 users checkout succeeds 32% / shed 68%, public catalog 28% / 72%; at 100 users checkout 15% / 85%, public catalog 12% / 88%, kiosk lookups 0% ok (per-IP limiter). The DB pool is connectionLimit 10 / queueLimit 20 (server/db.js), so ~30 requests can be in flight. Each circulation also runs buildRecs (3 full-table queries) and /api/catalog/public returns every book-copy row including cover data. Shedding is correct behaviour (no 5xx, invariants clean, no stuck loans, clients retried 2,166 / 5,728 times) but capacity for concurrent users is the decision: raise pool/queue, slim the heavy queries, or accept. Measured on a shared development machine at ~100% CPU, so absolute numbers are indicative. DECISION (2026-12-03): DB pool raised to connectionLimit 25 / queueLimit 100 (server/db.js; pool-size.test.js); load tiers re-measured below. RESULT after the change (mixed workload with hot copies/patrons, shared dev machine): 0% of requests shed at 10, 50 and 100 users, 0 defects, no stuck loans; checkout p95 (successful requests) 265 / 357 / 501 ms. Raising the pool exposed F-15 (deadlock), now fixed.

**F-09** Login storm of 80 requests: ~22 x 429; kiosk lookups at 100 VUs: ~1,300-2,100 x 429 (with Retry-After). Correct behavior, but several kiosks behind one NAT/reverse proxy share one budget. DECISION (2026-12-03): left as is and documented: each kiosk and desk PC on a library LAN has its own IP and therefore its own budget; only a proxy/NAT in front of the server would share one.

**F-10** While a 50-user load ran, reloading /desk showed "�", "0 checkouts recorded" and "No recent circulation" with no error or retry hint; /loans showed "0 records / All loans 0" while also listing rows. 503 is treated as empty data instead of "server busy, retry". Kiosk handles it better (shows the server message, e.g. "too many lookups"). DECISION (2026-12-03): Desk and Loans show a "server busy, retrying" banner, retry with backoff (client/src/lib/busy-retry.js, tested in server/test/busy-retry.test.js), and a Retry button when it finally fails; zeros are never shown as data. Verified in the browser against the test API.

**F-11** With 5,000 seeded loans, /desk shows Circulation volume 500, "500 checkouts recorded", and /loans shows "500 records". Desk.jsx and Loans.jsx call /api/loans without paging; the API default limit is 500 (server/routes/loans.routes.js). Throughput chart, top reader and most-borrowed are computed from the 500 newest loans only, so totals are wrong once a library passes 500 loans. Fix needs a design choice (server-side aggregate endpoint vs. paging). DECISION (2026-12-03): new GET /api/stats/overview (aggregates over all loans), GET /api/loans/summary, and paged/searchable GET /api/loans (status=returned, q, limit/offset); Desk uses the overview, Loans pages 100 at a time with server-side search. Regression: server/test/stats.test.js with 600 extra loans. Verified in the browser with 5,000 loans.

**F-12** GET /api/patrons/%E0%A4%A/recommendations and POST /api/auth/login with a non-string password or array username returned 500 (stack logged); circulation with array codes hit a SQL parse error. Fixed: the global handler honours 4xx err.status, login and circulation validate string types. Regression: server/test/bad-input.test.js.

**F-13** Any non-application error (deadlock after retries, lost connection) was answered 400 "request failed", i.e. a client fault. Now 500 for unexpected errors; 400 only for known application errors. Regression: bad-input.test.js.

**F-14** git HEAD has router.post("/", auth, requireRole("admin"), ...) in server/routes/catalog.routes.js; the uncommitted working-tree version drops requireRole, so any signed-in staff account can add books. This predates the validation work (found in review); confirm whether it is intended. DECISION (2026-12-03): intentional: staff may add books. Policy comment in server/middleware/auth.js updated; server/test/catalog-permissions.test.js documents it (staff can add books, still cannot change copy condition).

**F-15** Found after the pool was raised (F-08), when requests truly ran in parallel: at 50 and 100 users two returns per run failed with 500 "request failed" (Deadlock found when trying to get lock), leaving the copy Borrowed and later checkouts rejected with "copy already borrowed". Cause: checkout locks copy then patron, but the return path locked the patron's loan range without the patron row lock, so the two took index-range locks in opposite order. Fixed: return now takes the patron row lock in the same order, and deadlock retries raised from 3 to 5 with jitter (server/services/circulation.service.js). Regression: server/test/circulation-concurrency.test.js (reproduced red in 1 of 3 runs before the fix, 5 of 5 green after).

## Calls I made
- Thesis ranges leave gaps (e.g. 0.695, 39.95, 4.205); a score takes the band whose lower bound it reaches, and Likert means are rounded to 2 dp first.
- Added an optional `ML_MODEL_PATH` env var so the isolated test instance serves its own artifact.
- The standalone tri-hybrid ranker is evaluated in Node through the production `recommend()`, not ported to Python.
