const fs = require('node:fs');
const path = require('node:path');
const { recommend } = require('./recommender');
const { sharesGenre } = require('./genres');

// ML_MODEL_PATH lets an isolated test instance serve its own artifact.
const MODEL_PATH = process.env.ML_MODEL_PATH
  ? path.resolve(process.env.ML_MODEL_PATH)
  : path.join(__dirname, 'artifacts', 'model.json');

// Node-only: the artifact is read from disk; Python is never started at serve time.
function vectorsAreFinite(vectors) {
  return vectors.every((vector) =>
    Array.isArray(vector) && vector.every((v) => typeof v === 'number' && Number.isFinite(v))
  );
}

// Called once at startup. Each rejected synthetic artifact emits exactly one
// warning; request-time scoring never logs because loadModel is not re-run.
function loadModel(filePath = MODEL_PATH, { warn = true } = {}) {
  try {
    const model = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!model || typeof model !== 'object' || Array.isArray(model)) return null;
    // A synthetic (demo-trained) artifact has fabricated patron/book ids that
    // collide with live ids. Treat it as unusable so the API serves baseline
    // recommendations until a model trained on real loans replaces it.
    if (model.synthetic === true) {
      if (warn) console.warn('ML artifact is synthetic (pipeline verification only): using baseline recommendations until a model trained on real loans is generated.');
      return null;
    }
    if (!Array.isArray(model.userIds) || !Array.isArray(model.userVectors) ||
        model.userIds.length !== model.userVectors.length) return null;
    if (!Array.isArray(model.itemIds) || !Array.isArray(model.itemVectors) ||
        model.itemIds.length !== model.itemVectors.length) return null;
    // A corrupt artifact must be rejected so callers fall back, rather than
    // being scored with non-finite entries silently coerced to zero.
    if (!vectorsAreFinite(model.userVectors) || !vectorsAreFinite(model.itemVectors)) return null;
    return model;
  } catch {
    return null;
  }
}

function findUserIndex(userIds, patronId) {
  let i = userIds.indexOf(patronId);
  if (i === -1 && typeof patronId === 'number') i = userIds.indexOf(String(patronId));
  if (i === -1 && typeof patronId === 'string') {
    const n = Number(patronId);
    if (Number.isFinite(n)) i = userIds.indexOf(n);
  }
  return i;
}

function dot(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = i < b.length ? b[i] : 0;
    // Reject corrupt entries instead of silently coercing them to 0 via `|| 0`.
    if (!Number.isFinite(x) || !Number.isFinite(y)) return NaN;
    sum += x * y;
  }
  return Number.isFinite(sum) ? sum : NaN;
}

function recommendWithModel({ patronId, scannedBookId, catalog, historyIds, model, k = 5, coBorrow = {}, popularity } = {}) {
  const cat = Array.isArray(catalog) ? catalog : [];
  // Compare as strings so a string id (e.g. '2') excludes the same catalog row
  // as the number 2. A missing scan must stay missing — no synthetic context.
  const scanned = scannedBookId == null
    ? null
    : cat.find((b) => b.id != null && String(b.id) === String(scannedBookId)) || null;

  // Baseline fallback receives the real scan context (possibly null).
  const fallback = () => recommend(
    historyIds || [],
    scanned,
    cat,
    coBorrow,
    popularity || model?.popularity || {},
    k
  );

  if (!model) return fallback();
  const ui = findUserIndex(model.userIds || [], patronId);
  const userVector = ui >= 0 ? model.userVectors?.[ui] : null;
  // An all-zero vector is a cold-start user: ALS learned nothing for them, so
// fall back to co-borrow/metadata instead of scoring every item at dot 0.
if (!Array.isArray(userVector) || !userVector.some((x) => x !== 0)) return fallback();

  // Artifact ids come from JSON (strings) while catalog ids come from MySQL
  // (numbers). Normalise every lookup to a string so a numeric catalog id and
  // its string form cannot silently score as different books.
  const idKey = (id) => String(id);
  const itemIndex = new Map((model.itemIds || []).map((id, i) => [idKey(id), i]));
  const skip = new Set((historyIds || []).map(idKey));
  if (scanned) skip.add(idKey(scanned.id));

  const meta = model.metadata || {};
  // Use the live popularity computed from the current DB when the caller
  // supplied it. Using the artifact snapshot here made patrons inside the
  // artifact rank on stale counts while fallback patrons used live counts.
  const pops = (popularity && typeof popularity === 'object')
    ? popularity
    : (model.popularity || {});
  const scan = scanned
    ? { author: scanned.author ?? meta[idKey(scanned.id)]?.author, genre: scanned.genre ?? meta[idKey(scanned.id)]?.genre }
    : (meta[idKey(scannedBookId)] || {});

  const scored = cat
    .filter((b) => !skip.has(idKey(b.id)))
    .map((b) => {
      const ii = itemIndex.get(idKey(b.id));
      const iv = ii === undefined ? null : model.itemVectors?.[ii];
      const d = Array.isArray(iv) ? dot(userVector, iv) : 0;
      const bookMeta = meta[idKey(b.id)] || {};
      const sameAuthor = scan.author !== undefined && (b.author ?? bookMeta.author) === scan.author;
      const bookGenre = b.genre ?? bookMeta.genre;
      const sameGenre = scan.genre !== undefined && (bookGenre === scan.genre || sharesGenre(bookGenre, scan.genre));
      const rawPop = Number(pops[idKey(b.id)] ?? pops[b.id] ?? 0);
      const pop = Number.isFinite(rawPop) ? rawPop : 0;
      const score = d + (sameAuthor ? 0.5 : 0) + (sameGenre ? 0.25 : 0) + 0.05 * Math.min(pop, 5);
      return { id: b.id, score, dot: d };
    });

  // A directly supplied corrupt model (one that bypassed loadModel) must fall
  // back to the baseline instead of producing quietly zeroed scores.
  if (scored.some((r) => !Number.isFinite(r.dot) || !Number.isFinite(r.score))) return fallback();

  return scored
    .sort((a, b) => b.score - a.score || b.dot - a.dot || a.id - b.id)
    .slice(0, k)
    .map((r) => r.id);
}

// Startup visibility: a valid-looking artifact can still be stale or trained
// on too few patrons to personalise anyone. Warn instead of serving silently.
function describeModel(model) {
  if (!model) return { loaded: false };
  const activeUsers = (model.userVectors || []).filter(
    (v) => Array.isArray(v) && v.some((x) => x !== 0)
  ).length;
  const activeItems = (model.itemVectors || []).filter(
    (v) => Array.isArray(v) && v.some((x) => x !== 0)
  ).length;
  const trained = Date.parse(model.trainedAt || '');
  return {
    loaded: true,
    users: (model.userIds || []).length,
    items: (model.itemIds || []).length,
    factors: model.factors,
    activeUsers,
    activeItems,
    ageDays: Number.isFinite(trained) ? Math.floor((Date.now() - trained) / 86400000) : null,
  };
}

function logModelHealth() {
  const info = describeModel(loadModel(MODEL_PATH, { warn: false }));
  if (!info.loaded) {
    console.warn('ML model not loaded: recommendations use the tri-hybrid baseline.');
    return info;
  }
  console.log(`ML model loaded: ${info.users} users / ${info.items} items, ${info.activeUsers} non-zero user vectors, ${info.activeItems} non-zero item vectors, ${info.ageDays ?? 'unknown'} days old`);
  if (info.ageDays !== null && info.ageDays > 30) {
    console.warn(`ML artifact is ${info.ageDays} days old; retrain to refresh its factors and popularity.`);
  }
  if (info.activeUsers < info.users / 2) {
    console.warn(`ML artifact has only ${info.activeUsers}/${info.users} non-zero user vectors; most patrons will receive baseline-style rankings.`);
  }
  return info;
}

module.exports = { recommendWithModel, loadModel, MODEL_PATH, describeModel, logModelHealth };
