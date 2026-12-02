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
- Invariants: clean. Logs added 842 vs 842 successful circulations.
- Login storm (80 requests): {"200":51,"429":22,"503":7}. Model-file swap under load: {"ok":142}.
- Defects: 0.

| Endpoint | requests | outcomes | p50 ms | p95 ms | p99 ms |
|---|---|---|---|---|---|
| checkout | 275 | ok: 275 | 329.69 | 870.45 | 951.74 |
| return | 275 | ok: 275 | 299.11 | 784.78 | 976.41 |
| kiosk-recs | 50 | ok: 50 | 42.38 | 431.86 | 525.53 |
| catalog-public | 100 | ok: 100 | 7.96 | 18.41 | 19.94 |
| catalog | 50 | ok: 50 | 14.24 | 21.68 | 36.14 |
| loans | 50 | ok: 50 | 61.93 | 80.74 | 105.14 |

### 50 concurrent users (20s mixed workload)

- Same-copy race: 1 success(es) (expected 1). Borrow-limit race: 3 (expected 3).
- Invariants: clean. Logs added 4992 vs 4992 successful circulations.
- Login storm (80 requests): {"200":52,"429":21,"503":7}. Model-file swap under load: {"ok":958}.
- Defects: 0.

| Endpoint | requests | outcomes | p50 ms | p95 ms | p99 ms |
|---|---|---|---|---|---|
| checkout | 4477 | backpressure: 2943, ok: 1534 | 7.80 | 221.35 | 323.23 |
| kiosk-recs | 882 | backpressure: 102, ok: 18, rate-limited: 762 | 4.03 | 16.85 | 72.09 |
| catalog-public | 1763 | backpressure: 1267, ok: 496 | 5.27 | 79.16 | 113.52 |
| catalog | 880 | backpressure: 602, ok: 278 | 5.95 | 138.19 | 185.51 |
| loans | 879 | backpressure: 603, ok: 276 | 6.17 | 185.07 | 239.56 |
| return | 1534 | ok: 1534 | 154.53 | 274.15 | 352.57 |

### 100 concurrent users (20s mixed workload)

- Same-copy race: 1 success(es) (expected 1). Borrow-limit race: 3 (expected 3).
- Invariants: clean. Logs added 1364 vs 1364 successful circulations.
- Login storm (80 requests): {"200":50,"429":22,"503":8}. Model-file swap under load: {"ok":112}.
- Defects: 0.

| Endpoint | requests | outcomes | p50 ms | p95 ms | p99 ms |
|---|---|---|---|---|---|
| checkout | 7445 | backpressure: 6879, ok: 566 | 19.86 | 336.53 | 740.37 |
| kiosk-recs | 1458 | backpressure: 120, rate-limited: 1338 | 13.74 | 29.23 | 43.13 |
| catalog-public | 2913 | backpressure: 2736, ok: 177 | 13.19 | 85.52 | 266.72 |
| catalog | 1455 | backpressure: 1369, ok: 86 | 14.33 | 212.42 | 423.78 |
| loans | 1454 | backpressure: 1368, ok: 86 | 17.32 | 257.61 | 453.97 |
| return | 566 | ok: 566 | 404.07 | 884.10 | 1147.93 |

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
| undefined | undefined | undefined | undefined | undefined |
| F-10 | medium | ui | Dashboard and loans page show silent empty/inconsistent state when the API answers 503 | needs-decision |
| F-11 | high | scale | Desk KPIs and the Loans page silently truncate at 500 loans | needs-decision |

**undefined** undefined

**F-10** While a 50-user load ran, reloading /desk showed "�", "0 checkouts recorded" and "No recent circulation" with no error or retry hint; /loans showed "0 records / All loans 0" while also listing rows. 503 is treated as empty data instead of "server busy, retry". Kiosk handles it better (shows the server message, e.g. "too many lookups").

**F-11** With 5,000 seeded loans, /desk shows Circulation volume 500, "500 checkouts recorded", and /loans shows "500 records". Desk.jsx and Loans.jsx call /api/loans without paging; the API default limit is 500 (server/routes/loans.routes.js). Throughput chart, top reader and most-borrowed are computed from the 500 newest loans only, so totals are wrong once a library passes 500 loans. Fix needs a design choice (server-side aggregate endpoint vs. paging).

## Calls I made
- Thesis ranges leave gaps (e.g. 0.695, 39.95, 4.205); a score takes the band whose lower bound it reaches, and Likert means are rounded to 2 dp first.
- Added an optional `ML_MODEL_PATH` env var so the isolated test instance serves its own artifact.
- The standalone tri-hybrid ranker is evaluated in Node through the production `recommend()`, not ported to Python.
