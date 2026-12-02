SYNTHETIC DATA - NOT THESIS RESULTS (pipeline verification only)

# Thesis Chapter 2 Validation Report

## Formula verification
Precision@K, Recall@K and MRR are implemented in `server/scripts/validation/metrics.js` and checked against hand-computed fixtures (`fixtures/metrics.json`) that `ml/evaluate.py` is also checked against (`ml/test_metric_fixtures.py`). LRR, the paired t-test (p-values pinned to scipy at df 4 and df 99), Likert weighted mean, sample SD (N-1) and all scale boundaries are in `stats.js` (`server/test/validation-*.test.js`).

## Effectiveness
Chronological 80/20 split: 4000 train / 1000 test loans; sessions: all 300, returning 260, cold-start 40.

### all / strict relevance

| Ranker | P@3 | P@5 | P@10 | R@3 | R@5 | R@10 | MRR@3 | MRR@5 | MRR@10 |
|---|---|---|---|---|---|---|---|---|---|
| deployed | 0.111 (Poor) | 0.094 (Poor) | 0.066 (Poor) | 0.123 (Unacceptable) | 0.171 (Unacceptable) | 0.225 (Unacceptable) | 0.191 (Poor) | 0.212 (Poor) | 0.228 (Poor) |
| trihybrid | 0.114 (Poor) | 0.094 (Poor) | 0.068 (Poor) | 0.126 (Unacceptable) | 0.175 (Unacceptable) | 0.241 (Unacceptable) | 0.205 (Poor) | 0.227 (Poor) | 0.244 (Poor) |
| popularity | 0.052 (Poor) | 0.049 (Poor) | 0.049 (Poor) | 0.050 (Unacceptable) | 0.076 (Unacceptable) | 0.149 (Unacceptable) | 0.091 (Poor) | 0.106 (Poor) | 0.127 (Poor) |

### all / thesis relevance

| Ranker | P@3 | P@5 | P@10 | R@3 | R@5 | R@10 | MRR@3 | MRR@5 | MRR@10 |
|---|---|---|---|---|---|---|---|---|---|
| deployed | 0.860 (Optimal) | 0.807 (Optimal) | 0.711 (Optimal) | 0.082 (Unacceptable) | 0.124 (Unacceptable) | 0.215 (Unacceptable) | 0.903 (Optimal) | 0.909 (Optimal) | 0.915 (Optimal) |
| trihybrid | 0.846 (Optimal) | 0.781 (Optimal) | 0.655 (Acceptable) | 0.080 (Unacceptable) | 0.121 (Unacceptable) | 0.199 (Unacceptable) | 0.889 (Optimal) | 0.896 (Optimal) | 0.902 (Optimal) |
| popularity | 0.419 (Moderate) | 0.459 (Moderate) | 0.484 (Moderate) | 0.040 (Unacceptable) | 0.069 (Unacceptable) | 0.144 (Unacceptable) | 0.553 (Acceptable) | 0.584 (Acceptable) | 0.592 (Acceptable) |

### returning / strict relevance

| Ranker | P@3 | P@5 | P@10 | R@3 | R@5 | R@10 | MRR@3 | MRR@5 | MRR@10 |
|---|---|---|---|---|---|---|---|---|---|
| deployed | 0.100 (Poor) | 0.083 (Poor) | 0.052 (Poor) | 0.129 (Unacceptable) | 0.178 (Unacceptable) | 0.222 (Unacceptable) | 0.176 (Poor) | 0.195 (Poor) | 0.205 (Poor) |
| trihybrid | 0.104 (Poor) | 0.083 (Poor) | 0.054 (Poor) | 0.132 (Unacceptable) | 0.183 (Unacceptable) | 0.241 (Unacceptable) | 0.192 (Poor) | 0.212 (Poor) | 0.225 (Poor) |
| popularity | 0.032 (Poor) | 0.031 (Poor) | 0.031 (Poor) | 0.045 (Unacceptable) | 0.069 (Unacceptable) | 0.135 (Unacceptable) | 0.060 (Poor) | 0.072 (Poor) | 0.090 (Poor) |

### returning / thesis relevance

| Ranker | P@3 | P@5 | P@10 | R@3 | R@5 | R@10 | MRR@3 | MRR@5 | MRR@10 |
|---|---|---|---|---|---|---|---|---|---|
| deployed | 0.964 (Optimal) | 0.905 (Optimal) | 0.795 (Optimal) | 0.081 (Unacceptable) | 0.125 (Unacceptable) | 0.211 (Unacceptable) | 0.998 (Optimal) | 0.998 (Optimal) | 0.998 (Optimal) |
| trihybrid | 0.947 (Optimal) | 0.876 (Optimal) | 0.730 (Optimal) | 0.080 (Unacceptable) | 0.121 (Unacceptable) | 0.193 (Unacceptable) | 0.982 (Optimal) | 0.984 (Optimal) | 0.984 (Optimal) |
| popularity | 0.455 (Moderate) | 0.504 (Acceptable) | 0.534 (Acceptable) | 0.033 (Unacceptable) | 0.061 (Unacceptable) | 0.129 (Unacceptable) | 0.594 (Acceptable) | 0.624 (Acceptable) | 0.626 (Acceptable) |

### coldStart / strict relevance

| Ranker | P@3 | P@5 | P@10 | R@3 | R@5 | R@10 | MRR@3 | MRR@5 | MRR@10 |
|---|---|---|---|---|---|---|---|---|---|
| deployed | 0.183 (Poor) | 0.165 (Poor) | 0.162 (Poor) | 0.084 (Unacceptable) | 0.123 (Unacceptable) | 0.241 (Unacceptable) | 0.287 (Poor) | 0.328 (Moderate) | 0.372 (Moderate) |
| trihybrid | 0.183 (Poor) | 0.165 (Poor) | 0.162 (Poor) | 0.084 (Unacceptable) | 0.123 (Unacceptable) | 0.241 (Unacceptable) | 0.287 (Poor) | 0.328 (Moderate) | 0.372 (Moderate) |
| popularity | 0.183 (Poor) | 0.165 (Poor) | 0.162 (Poor) | 0.084 (Unacceptable) | 0.123 (Unacceptable) | 0.241 (Unacceptable) | 0.287 (Poor) | 0.328 (Moderate) | 0.372 (Moderate) |

### coldStart / thesis relevance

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
- Invariants: clean. Logs added 3460 vs 3460 successful circulations.
- Login storm (80 requests): {"200":52,"429":22,"503":6}. Model-file swap under load: {"ok":600}.
- Defects (5xx other than 503, unexpected 4xx, invalid recommendations): 0. This is not a capacity verdict: see the success and shed columns below.
- Model-swap probe: good artifact stable = true, fallback observed for bad artifacts = true.
- Client retries on 503 during the run: 0; open loans afterwards: 0.

| Endpoint | requests | success | shed (503) | outcomes | p50 ok ms | p95 ok ms | p99 ok ms |
|---|---|---|---|---|---|---|---|
| checkout | 903 | 100.0% | 0.0% | ok: 903 | 51.15 | 297.57 | 656.11 |
| return | 1126 | 100.0% | 0.0% | ok: 1126 | 40.74 | 239.93 | 417.52 |
| hot-patron | 107 | 100.0% | 0.0% | ok: 107 | 58.77 | 339.77 | 456.47 |
| hot-copy | 116 | 100.0% | 0.0% | ok: 116 | 51.09 | 441.96 | 722.32 |
| kiosk-recs | 222 | 50.9% | 0.0% | ok: 113, rate-limited: 109 | 32.09 | 297.28 | 359.99 |
| catalog-public | 444 | 100.0% | 0.0% | ok: 444 | 5.70 | 16.68 | 29.57 |
| catalog | 222 | 100.0% | 0.0% | ok: 222 | 6.84 | 21.43 | 33.72 |
| loans | 221 | 100.0% | 0.0% | ok: 221 | 40.23 | 69.09 | 77.92 |

### 50 concurrent users (20s mixed workload)

- Same-copy race: 1 success(es) (expected 1). Borrow-limit race: 3 (expected 3).
- Invariants: clean. Logs added 4176 vs 4176 successful circulations.
- Login storm (80 requests): {"200":43,"429":22,"503":15}. Model-file swap under load: {"ok":972}.
- Defects (5xx other than 503, unexpected 4xx, invalid recommendations): 0. This is not a capacity verdict: see the success and shed columns below.
- Model-swap probe: good artifact stable = true, fallback observed for bad artifacts = true.
- Client retries on 503 during the run: 2166; open loans afterwards: 0.

| Endpoint | requests | success | shed (503) | outcomes | p50 ok ms | p95 ok ms | p99 ok ms |
|---|---|---|---|---|---|---|---|
| checkout | 2920 | 31.7% | 68.3% | backpressure: 1995, ok: 925 | 195.32 | 519.73 | 715.09 |
| hot-copy | 374 | 20.6% | 67.9% | backpressure: 254, ok: 77, business-reject: 43 | 218.10 | 465.07 | 767.30 |
| hot-patron | 344 | 32.0% | 67.2% | backpressure: 231, ok: 110, business-reject: 3 | 202.52 | 531.74 | 715.66 |
| kiosk-recs | 707 | 5.1% | 10.9% | backpressure: 77, ok: 36, rate-limited: 594 | 105.98 | 515.74 | 525.48 |
| catalog-public | 1414 | 28.4% | 71.6% | backpressure: 1013, ok: 401 | 67.93 | 229.08 | 418.29 |
| return | 1112 | 100.0% | 0.0% | ok: 1112 | 193.33 | 450.94 | 685.32 |
| catalog | 706 | 26.2% | 73.8% | backpressure: 521, ok: 185 | 121.49 | 361.90 | 537.61 |
| loans | 706 | 29.2% | 70.8% | backpressure: 500, ok: 206 | 166.61 | 299.32 | 388.78 |

### 100 concurrent users (20s mixed workload)

- Same-copy race: 1 success(es) (expected 1). Borrow-limit race: 3 (expected 3).
- Invariants: clean. Logs added 4464 vs 4464 successful circulations.
- Login storm (80 requests): {"200":52,"429":22,"503":6}. Model-file swap under load: {"ok":997}.
- Defects (5xx other than 503, unexpected 4xx, invalid recommendations): 0. This is not a capacity verdict: see the success and shed columns below.
- Model-swap probe: good artifact stable = true, fallback observed for bad artifacts = true.
- Client retries on 503 during the run: 5728; open loans afterwards: 0.

| Endpoint | requests | success | shed (503) | outcomes | p50 ok ms | p95 ok ms | p99 ok ms |
|---|---|---|---|---|---|---|---|
| checkout | 7152 | 15.1% | 84.9% | backpressure: 6071, ok: 1081 | 175.90 | 551.62 | 1279.19 |
| hot-patron | 855 | 10.8% | 85.1% | backpressure: 728, ok: 92, business-reject: 35 | 191.48 | 428.28 | 701.94 |
| hot-copy | 908 | 6.4% | 86.0% | backpressure: 781, ok: 58, business-reject: 69 | 182.41 | 465.97 | 702.83 |
| kiosk-recs | 1748 | 0.0% | 6.5% | backpressure: 113, rate-limited: 1635 | 0.00 | 0.00 | 0.00 |
| catalog-public | 3494 | 11.8% | 88.2% | backpressure: 3082, ok: 412 | 61.90 | 164.92 | 488.75 |
| catalog | 1745 | 12.1% | 87.9% | backpressure: 1534, ok: 211 | 115.30 | 277.86 | 645.36 |
| loans | 1743 | 12.9% | 87.1% | backpressure: 1519, ok: 224 | 141.92 | 264.41 | 401.52 |
| return | 1231 | 100.0% | 0.0% | ok: 1231 | 169.70 | 364.82 | 478.70 |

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
| F-01 | medium | effectiveness | Thesis 'metadata' relevance rule is almost trivially satisfied | needs-decision |
| F-02 | info | effectiveness | Strict precision/recall fall in the thesis Poor/Unacceptable bands on the synthetic set | open |
| F-03 | info | effectiveness | Cold-start sessions are identical for all rankers (popularity fallback) | fixed |
| F-04 | low | seed | Chronological 80/20 split initially left no cold-start patrons | fixed |
| F-05 | medium | serving | Recommendations include titles with no copy on the shelf | needs-decision |
| F-06 | high | concurrency | Auth middleware answered 401 "login required" when the DB pool queue was full, signing staff out under load | fixed |
| F-07 | medium | concurrency | Kiosk recommendations and public catalog returned 500 instead of 503 when the pool queue was full | fixed |
| F-08 | high | capacity | Most requests get 503 "server busy" at 50-100 concurrent users (68-74% at 50, 85-88% at 100) | needs-decision |
| F-09 | low | capacity | Per-IP rate limits (login 60/min, kiosk lookup 120/min) are shared by everyone behind one address | needs-decision |
| F-10 | medium | ui | Dashboard and loans page show silent empty/inconsistent state when the API answers 503 | needs-decision |
| F-11 | high | scale | Desk KPIs and the Loans page silently truncate at 500 loans | needs-decision |
| F-12 | medium | input-validation | Malformed input produced 500s | fixed |
| F-13 | medium | error-handling | POST /api/circulation reported unexpected server errors as 400 | fixed |
| F-14 | high | authorization | POST /api/catalog no longer requires the admin role in the working tree | needs-decision |

**F-01** node scripts/validation/eval-effectiveness.js: returning patrons P@5 = 0.905 (thesis rule) vs 0.083 (strict held-out rule). A suggestion is 'relevant' if it shares author/genre with ANY history book, so with 6 genres most of the catalog is relevant. The thesis Optimal band (>=0.70) is reached without real predictive power; report both rules.

**F-02** Returning patrons strict P@5=0.083, R@5=0.178, MRR@5=0.195 (deployed). ALS-only ml (evaluate.py) is not better than popularity or the heuristic (paired t-test p>0.05). Synthetic data only; real library data is needed for thesis numbers.

**F-03** coldStart cohort: deployed = trihybrid = popularity on every metric, as designed (all-zero ALS vector falls back to baseline with no scanned book).

**F-04** Seed generator placed late joiners by time (85% of timeline) but the split is by count; fixed so late joiners start after the 80% loan-count mark. Regression covered by validation-effectiveness test (coldStart >= 5).

**F-05** serving-check: patron P-1033 top recommendation (book 1047) stays recommended after all 3 of its copies are borrowed. Thesis (p.20) says the top 3-5 AVAILABLE titles go on the receipt; buildRecs() in server/ml/features.js does not filter by availability.

**F-06** run-load --vus 50 (before fix): ~1,800 checkouts and ~350 catalog/loan reads returned 401; client api() clears the token and redirects to /login on 401. Cause: server/middleware/auth.js caught every error (including ER_POOL_QUEUE_LIMIT) as a bad login. Fixed: pool-busy -> 503 "server busy", other DB errors -> 500; bad token still 401. Regression: server/test/pool-busy.test.js.

**F-07** run-load --vus 50 (before fix): GET /api/patrons/:code/recommendations -> 500 "request failed"; GET /api/catalog/public -> 500 "could not load catalog" (723 of ~1,050). Fixed with shared isPoolBusy() in server/errors.js -> 503. Regression: server/test/pool-busy.test.js.

**F-08** Final run, mixed workload with hot copies/patrons: at 50 users checkout succeeds 32% / shed 68%, public catalog 28% / 72%; at 100 users checkout 15% / 85%, public catalog 12% / 88%, kiosk lookups 0% ok (per-IP limiter). The DB pool is connectionLimit 10 / queueLimit 20 (server/db.js), so ~30 requests can be in flight. Each circulation also runs buildRecs (3 full-table queries) and /api/catalog/public returns every book-copy row including cover data. Shedding is correct behaviour (no 5xx, invariants clean, no stuck loans, clients retried 2,166 / 5,728 times) but capacity for concurrent users is the decision: raise pool/queue, slim the heavy queries, or accept. Measured on a shared development machine at ~100% CPU, so absolute numbers are indicative.

**F-09** Login storm of 80 requests: ~22 x 429; kiosk lookups at 100 VUs: ~1,300-2,100 x 429 (with Retry-After). Correct behavior, but several kiosks behind one NAT/reverse proxy share one budget.

**F-10** While a 50-user load ran, reloading /desk showed "�", "0 checkouts recorded" and "No recent circulation" with no error or retry hint; /loans showed "0 records / All loans 0" while also listing rows. 503 is treated as empty data instead of "server busy, retry". Kiosk handles it better (shows the server message, e.g. "too many lookups").

**F-11** With 5,000 seeded loans, /desk shows Circulation volume 500, "500 checkouts recorded", and /loans shows "500 records". Desk.jsx and Loans.jsx call /api/loans without paging; the API default limit is 500 (server/routes/loans.routes.js). Throughput chart, top reader and most-borrowed are computed from the 500 newest loans only, so totals are wrong once a library passes 500 loans. Fix needs a design choice (server-side aggregate endpoint vs. paging).

**F-12** GET /api/patrons/%E0%A4%A/recommendations and POST /api/auth/login with a non-string password or array username returned 500 (stack logged); circulation with array codes hit a SQL parse error. Fixed: the global handler honours 4xx err.status, login and circulation validate string types. Regression: server/test/bad-input.test.js.

**F-13** Any non-application error (deadlock after retries, lost connection) was answered 400 "request failed", i.e. a client fault. Now 500 for unexpected errors; 400 only for known application errors. Regression: bad-input.test.js.

**F-14** git HEAD has router.post("/", auth, requireRole("admin"), ...) in server/routes/catalog.routes.js; the uncommitted working-tree version drops requireRole, so any signed-in staff account can add books. This predates the validation work (found in review); confirm whether it is intended.

## Calls I made
- Thesis ranges leave gaps (e.g. 0.695, 39.95, 4.205); a score takes the band whose lower bound it reaches, and Likert means are rounded to 2 dp first.
- Added an optional `ML_MODEL_PATH` env var so the isolated test instance serves its own artifact.
- The standalone tri-hybrid ranker is evaluated in Node through the production `recommend()`, not ported to Python.
