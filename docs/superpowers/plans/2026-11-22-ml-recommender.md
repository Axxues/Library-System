# ML Recommender Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the hand-scored recommendations with an offline-trained implicit-feedback ALS model whose exported factors are scored inside Express, preserving the API contract.

**Architecture:** A Node export script reads MariaDB into JSON; a Python 3.12 script trains weighted ALS with `implicit` and writes a versioned `model.json`; Express loads that artifact once and scores `dot(userVector, itemVector)` plus a small metadata term, falling back to the existing `server/recommender.js` scorer for cold starts and missing artifacts. Evaluation is an offline Python script; no Python runtime is needed in production.

**Tech Stack:** Node 24, Express 5, mysql2, Python 3.12, `implicit`, `numpy`, `scipy`, `node --test`, `python -m unittest`.

**Spec:** `docs/superpowers/specs/2026-11-22-mysql-and-ml-recommender-design.md` (Phase 2)

## Global Constraints
- Production serves recommendations from `model.json` only; Python is never started by the API.
- Existing heuristic file `server/recommender.js` stays as the baseline scorer and fallback.
- Recommendation response shape stays `{ id, title }[]` with at most 5 items; `ms` still goes to `Logs`.
- Relevance has two reported definitions: strict held-out borrow (primary), thesis para. 252 "borrowed OR metadata match" (secondary).
- No real historical loan file has been supplied; if one arrives, add a CSV importer in Task 1 and rerun Tasks 3/6 on real data. Synthetic evaluation numbers are for pipeline verification only and must not be reported as thesis results.
- Git commit steps require the user-approved `safe.directory` fix first (see MySQL plan).

## Review Focus
- Missing/corrupt `model.json`: API must fall back, never 500 — pinned in Task 4.
- Unknown patron or scanned book: no vector → fallback, not a crash — pinned in Task 4.
- Cold-start patrons with no training history: popularity baseline, tested separately — pinned in Task 6.
- Held-out leakage: split must be global chronological, and history exclusion must match the test protocol — pinned in Task 6.
- Duplicate/ascending copy codes from Phase 1 must not be affected by the recommender rewrite — pinned in Task 5.

---

### Task 1: training-data export module

**Files:**
- Create: `server/ml-training-data.js`
- Create: `server/export-training-data.js`
- Create: `test/ml-training-data.test.js`

**Interfaces:**
- Consumes: `getPool()` from `server/db.js`.
- Produces: `buildTrainingData({ books, patrons, loans }) -> { patrons: [{id, code}], books: [{id, author, genre, title}], loans: [{patronId, bookId, checkoutAt}] }`; `exportTrainingData() -> Promise<object>` writing `ml/data/training.json`.

- [ ] **Step 1: Write the failing pure test**

```js
const test = require('node:test');
const assert = require('node:assert');
const { buildTrainingData } = require('../server/ml-training-data');
test('buildTrainingData maps raw rows to training json', () => {
  const out = buildTrainingData({
    books: [{ id: 1, title: 'Dune', author: 'Herbert', genre: 'Sci-Fi' }],
    patrons: [{ id: 7, code: 'P-0001' }],
    loans: [{ patronId: 7, copyId: 3, bookId: 1, checkoutAt: '2026-01-01' }],
  });
  assert.deepStrictEqual(out.patrons, [{ id: 7, code: 'P-0001' }]);
  assert.deepStrictEqual(out.books, [{ id: 1, title: 'Dune', author: 'Herbert', genre: 'Sci-Fi' }]);
  assert.strictEqual(out.loans[0].bookId, 1);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/ml-training-data.test.js`
Expected: FAIL with "Cannot find module".

- [ ] **Step 3: Implement the mapper and exporter**

`buildTrainingData` only selects/renames fields; no DB calls. `exportTrainingData` queries `Patrons`, `Books`, and `Loans JOIN BookCopies`, calls `buildTrainingData`, and writes pretty JSON to `ml/data/training.json` via `fs/promises`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/ml-training-data.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add server/ml-training-data.js server/export-training-data.js test/ml-training-data.test.js
git commit -m "feat: export recommender training data"
```

### Task 2: synthetic demo loan generator

**Files:**
- Create: `ml/generate_demo_loans.py`
- Create: `ml/test_generate_demo_loans.py`

**Interfaces:**
- Consumes: nothing external beyond the Python standard library.
- Produces: `ml/data/demo-loans.json` with ~30 patrons, ~40 books, ~600 loans, deterministic under a fixed seed.

- [ ] **Step 1: Write the failing test**

```python
import unittest, json, os
from generate_demo_loans import generate
class DemoLoansTest(unittest.TestCase):
    def test_shape_and_determinism(self):
        a = generate(seed=42)
        b = generate(seed=42)
        self.assertEqual(a, b)
        self.assertEqual(len(a['patrons']), 30)
        self.assertEqual(len(a['books']), 40)
        self.assertEqual(len(a['loans']), 600)
        self.assertTrue(all('author' in x and 'genre' in x for x in a['books']))
if __name__ == '__main__': unittest.main()
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd ml && python -m unittest test_generate_demo_loans.py -v`
Expected: FAIL with "cannot import name generate".

- [ ] **Step 3: Implement the generator**

`generate(seed=42)` builds 30 patrons, 40 books (author/genre affinity groups), and 600 loans with increasing ISO `checkoutAt` timestamps; `generate()` also writes `ml/data/demo-loans.json`. No real patron names.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd ml && python -m unittest test_generate_demo_loans.py -v`
Expected: PASS.

- [ ] **Step 5: Generate the fixture**

Run: `cd ml && python generate_demo_loans.py`
Expected: `ml/data/demo-loans.json` exists with the tested shape.

- [ ] **Step 6: Commit**

```bash
git add ml/generate_demo_loans.py ml/test_generate_demo_loans.py ml/data/demo-loans.json
git commit -m "test: add deterministic demo loan fixture"
```

### Task 3: ALS trainer and artifact

**Files:**
- Create: `ml/train.py`
- Create: `ml/test_train.py`

**Interfaces:**
- Consumes: `ml/data/training.json` or `ml/data/demo-loans.json` (`--input` flag).
- Produces: `ml/artifacts/model.json` with `{ version, trainedAt, factors, userIds, itemIds, userVectors, itemVectors, metadata, popularity }`; `train(data, factors=32) -> dict`.

- [ ] **Step 1: Install training dependencies**

Run: `python -m pip install -r ml/requirements.txt`
Expected: installs `implicit` ≥0.7.3, `numpy`, `scipy` and `threadpoolctl` (imported by `train.py`).

- [ ] **Step 2: Write the failing test**

```python
import unittest
from train import train
class TrainTest(unittest.TestCase):
    def test_artifact_schema(self):
        data = {'patrons':[{'id':1,'code':'P-0001'},{'id':2,'code':'P-0002'}],
                'books':[{'id':1,'title':'A','author':'X','genre':'G'},{'id':2,'title':'B','author':'X','genre':'G'}],
                'loans':[{'patronId':1,'bookId':1,'checkoutAt':'2026-01-01'},
                         {'patronId':2,'bookId':2,'checkoutAt':'2026-01-02'}]}
        m = train(data, factors=8)
        self.assertEqual(m['version'], 1)
        self.assertEqual(m['userIds'], [1,2])
        self.assertEqual(len(m['userVectors'][0]), 8)
        self.assertEqual(len(m['itemVectors'][0]), 8)
        self.assertIn('popularity', m)
```

- [ ] **Step 3: Run test to verify it fails**

Run: `cd ml && python -m unittest test_train.py -v`
Expected: FAIL with "cannot import name train".

- [ ] **Step 4: Implement training**

`train(data, factors=32)` builds a CSR user×book confidence matrix (loan counts), fits `implicit.als.AlternatingLeastSquares(factors=factors, regularization=0.1, iterations=15)`, and serializes user/item factors as plain lists keyed by the original IDs, plus author/genre metadata and popularity counts. `main()` reads `--input`, calls `train`, and atomically writes `ml/artifacts/model.json` via a temporary file + `os.replace`.

- [ ] **Step 5: Run test and generate artifact**

Run: `cd ml && python -m unittest test_train.py -v && python train.py --input data/demo-loans.json`
Expected: PASS; artifact written.

- [ ] **Step 6: Commit**

```bash
git add ml/train.py ml/test_train.py ml/artifacts/model.json
git commit -m "feat: train ALS recommender artifact"
```

### Task 4: Express-side model scorer

**Files:**
- Create: `server/ml-recommender.js`
- Create: `test/ml-recommender.test.js`

**Interfaces:**
- Consumes: `model.json` from Task 3, `recommend()` from `server/recommender.js`.
- Produces: `recommendWithModel({ patronId, scannedBookId, catalog, historyIds, model, k = 5 }) -> number[]`; `loadModel() -> object | null` reading `ml/artifacts/model.json`.

- [ ] **Step 1: Write the failing tests**

```js
test('model scoring ranks a known vector first', () => {
  const model = { version:1, userIds:[7], itemIds:[1,2], userVectors:[[1,0]], itemVectors:[[1,0],[0,1]], metadata:{}, popularity:{1:0,2:0} };
  const catalog = [{id:1,author:'X',genre:'G'},{id:2,author:'Y',genre:'H'}];
  assert.deepStrictEqual(recommendWithModel({ patronId:7, scannedBookId:null, catalog, historyIds:[], model, k:1 }), [1]);
});
test('falls back without a model or for unknown patron', () => {
  const catalog = [{id:1,author:'X',genre:'G'},{id:2,author:'X',genre:'G'}];
  assert.deepStrictEqual(recommendWithModel({ patronId:99, scannedBookId:null, catalog, historyIds:[], model:null, k:1 }), [2]);
});
test('never returns scanned or previously borrowed books', () => {
  const model = { version:1, userIds:[7], itemIds:[1,2,3], userVectors:[[1,0]], itemVectors:[[1,0],[0,1],[1,1]], metadata:{}, popularity:{} };
  const catalog = [{id:1,author:'X',genre:'G'},{id:2,author:'Y',genre:'H'},{id:3,author:'Z',genre:'I'}];
  const out = recommendWithModel({ patronId:7, scannedBookId:2, catalog, historyIds:[1], model, k:2 });
  assert.ok(!out.includes(1) && !out.includes(2));
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test test/ml-recommender.test.js`
Expected: FAIL with "Cannot find module".

- [ ] **Step 3: Implement the scorer**

For each candidate not in `historyIds` and not `scannedBookId`, score `dot(userVector, itemVector) + 0.5 * (sameAuthorAsScanned) + 0.25 * (sameGenreAsScanned) + 0.05 * min(popularity, 5)`; sort descending, break ties by higher dot then lower id; return top `k` ids. Return `[]` from a `loadModel()` helper when `model.json` is missing or invalid JSON. Delegate to the existing `recommend()` baseline when `model` is null or the patron has no vector.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test test/ml-recommender.test.js`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add server/ml-recommender.js test/ml-recommender.test.js
git commit -m "feat: score recommendations from exported model"
```

### Task 5: wire model into circulation and lookup endpoints

**Files:**
- Modify: `server/index.js:141-196`
- Add: `test/ml-integration.test.js`

**Interfaces:**
- Consumes: `recommendWithModel` from Task 4, `loadModel` from Task 4, `getTransaction` from the MySQL plan.
- Produces: unchanged `POST /api/circulation` and `GET /api/patrons/:code/recommendations` responses.

- [ ] **Step 1: Write the failing integration test**

`test/ml-integration.test.js`: log in as `staff1`, GET `/api/patrons/P-0001/recommendations`, assert 200, `recommendations.length <= 5`, every item has numeric `id` and string `title`, and `activeLoans` is an array. Also POST `/api/catalog` twice with `copies: 2` and assert the eight `B-COPY-*` codes are unique and ascending per call. For the fallback test, back up the current `ml/artifacts/model.json` bytes (or note its absence), write a fixture model there, call the endpoint, and restore the original bytes or delete the fixture in `finally`; reassert a 200 response.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/ml-integration.test.js`
Expected: FAIL because endpoints still call the old `buildRecs`.

- [ ] **Step 3: Replace buildRecs**

Load the model once at startup with `loadModel()`; in `buildRecs`, gather `catalog`, `historyIds`, `scannedBookId` and `patronId` as before, but call `recommendWithModel({...})` and map ids to `{ id, title }`. Keep the same SQL for history/co-borrow/popularity (needed by the baseline fallback) and the same `ms` logging call.

- [ ] **Step 4: Run full suite**

Run: `npm test` with server and MariaDB running.
Expected: all PASS.

- [ ] **Step 5: Commit**

```bash
git add server/index.js test/ml-integration.test.js
git commit -m "feat: serve ML recommendations on existing endpoints"
```

### Task 6: offline evaluation and report

**Files:**
- Create: `ml/evaluate.py`
- Create: `ml/test_evaluate.py`

**Interfaces:**
- Consumes: `ml/data/training.json` or `ml/data/demo-loans.json`, plus `train()` from Task 3.
- Produces: printed report with Precision@K, Recall@K, MRR@K for K=3/5/10, two relevance rules, popularity and heuristic baselines, paired t-test p-value.

- [ ] **Step 1: Write the failing test**

```python
import unittest
from evaluate import evaluate, split_temporal
class EvalTest(unittest.TestCase):
    def test_temporal_split_is_chronological(self):
        loans = [{'patronId':1,'bookId':i,'checkoutAt':f'2026-01-{i:02d}'} for i in range(1,11)]
        train, test = split_temporal(loans, 0.8)
        self.assertEqual(len(train), 8)
        self.assertTrue(max(x['checkoutAt'] for x in train) <= min(x['checkoutAt'] for x in test))
    def test_metrics_are_bounded(self):
        data = {'patrons':[{'id':1,'code':'P-1'}],'books':[{'id':i,'title':str(i),'author':'A','genre':'G'} for i in range(1,6)],'loans':[{'patronId':1,'bookId':i,'checkoutAt':f'2026-01-{i:02d}'} for i in range(1,6)]}
        report = evaluate(data)
        for k in (3,5,10):
            for rule in ('strict','thesis'):
                for metric in ('precision','recall','mrr'):
                    v = report[rule][metric][k]
                    self.assertGreaterEqual(v, 0.0); self.assertLessEqual(v, 1.0)
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd ml && python -m unittest test_evaluate.py -v`
Expected: FAIL with "cannot import name".

- [ ] **Step 3: Implement evaluation**

`split_temporal` sorts by `checkoutAt`, cuts at `round(n*0.8)`, returns train/test. `evaluate` trains on the train slice, ranks top-10 for each test session, computes strict relevance (book is in that patron's held-out loans) and thesis relevance (strict OR same author/genre as the patron's training history), then uses `scipy.stats.ttest_rel` for ML vs each baseline. Print a labeled report and return the nested dict used by the test.

- [ ] **Step 4: Run tests and produce a report**

Run: `cd ml && python -m unittest test_evaluate.py -v && python evaluate.py --input data/demo-loans.json`
Expected: PASS; report printed with a clear "synthetic data — not thesis results" banner.

- [ ] **Step 5: Commit**

```bash
git add ml/evaluate.py ml/test_evaluate.py
git commit -m "test: add offline recommender evaluation"
```

## Operating: retraining the production artifact

The committed `ml/artifacts/model.json` is trained on fabricated demo loans and
carries `"synthetic": true`. `loadModel()` rejects it, so the API serves the
baseline recommender until a real-trained artifact is generated. Do not remove
that flag from a demo artifact: its patron/book ids collide with live ids.

From the repository root, with MariaDB running and `.env` configured:

```bash
# 1. Install the offline training dependencies (includes threadpoolctl).
python -m pip install -r ml/requirements.txt

# 2. Export real loans from the seeded database into ml/data/training.json.
node server/export-training-data.js

# 3. Train and atomically replace the production artifact (unflagged = real).
python ml/train.py --input ml/data/training.json --output ml/artifacts/model.json

# 4. Restart the API so its startup-time loadModel() picks up the new artifact.
node server/index.js

# Optional pipeline check (no thesis claim until real loan history exists).
python ml/evaluate.py --input ml/data/training.json
```

Demo/pipeline verification only; the produced artifact is rejected at runtime:

```bash
python ml/train.py --input ml/data/demo-loans.json --synthetic --output ml/artifacts/demo-model.json
python ml/evaluate.py --input ml/data/demo-loans.json --synthetic
```
