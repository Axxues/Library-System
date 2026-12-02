'use strict';
// node scripts/validation/run-load.js --vus 10|50|100
const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });
const mysql = require('mysql2/promise');
const { borrowLimit, borrowLimitEnabled } = require('../../../shared/policy.json');
const { TEST_DB, TEST_BASE, RESULTS_DIR, MODEL_FULL, TMP_DIR, BANNER } = require('./config');
const { login } = require('./http');
const { startTestApi } = require('./start-test-api');
const load = require('./load');

const arg = (name, dflt) => { const i = process.argv.indexOf(name); return i > -1 ? Number(process.argv[i + 1]) : dflt; };

(async () => {
  const vus = arg('--vus', 10);
  const durationMs = arg('--seconds', 20) * 1000;
  if (!fs.existsSync(MODEL_FULL)) throw new Error('MODEL_FULL missing: run eval-effectiveness.js first');
  const pool = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 3306),
    ...require('../db-admin').adminConfig(), database: TEST_DB, connectionLimit: 2,
  });
  // --attach reuses an already-running test API (e.g. while browser tabs are open).
  fs.mkdirSync(TMP_DIR, { recursive: true });
  const goodCopy = path.join(TMP_DIR, 'model-good-copy.json');
  fs.copyFileSync(MODEL_FULL, goodCopy);
  const api = process.argv.includes('--attach') ? { stop: async () => {} } : await startTestApi();
  try {
    const token = await login(TEST_BASE);
    // Fixture reset: previous runs may have left loans open on the test database.
    const [[{ db }]] = await pool.query('SELECT DATABASE() AS db');
    require('./config').assertTestDb(db);
    const resetFixtures = async () => {
      await pool.query('UPDATE Loans SET returnAt=NOW() WHERE returnAt IS NULL');
      await pool.query("UPDATE BookCopies SET status='Available'");
    };
    await resetFixtures();
    // Every tier starts from the same dataset: drop loans/logs added by earlier tiers.
    await pool.query('DELETE FROM Loans WHERE id > 5000');
    await pool.query('DELETE FROM Logs');
    const [copies] = await pool.query('SELECT copyCode FROM BookCopies ORDER BY id');
    const copyCodes = copies.map((c) => c.copyCode);
    const patronCodes = Array.from({ length: 200 }, (_, i) => `P-${1001 + i}`);
    const [[{ n: logsBefore }]] = await pool.query("SELECT COUNT(*) AS n FROM Logs WHERE action IN ('checkout','return')");
    load.circulationCounter.ok = 0;

    const out = { banner: BANNER, vus, durationMs };
    out.sameCopyRace = await load.sameCopyRace({ base: TEST_BASE, token, patronCodes: patronCodes.slice(0, vus), copyCode: copyCodes[0] });
    out.limitRace = await load.limitRace({ base: TEST_BASE, token, patronCode: 'P-1250', copyCodes: copyCodes.slice(10, 20) });
    out.modelSwapProbe = await load.modelSwapProbe({ base: TEST_BASE, modelPath: MODEL_FULL, goodArtifactPath: goodCopy });
    await resetFixtures();
    out.mixed = await load.mixedWorkload({ base: TEST_BASE, token, vus, durationMs, patronCodes, copyCodes });
    await resetFixtures();
    out.modelSwap = await load.modelSwap({
      base: TEST_BASE, token, modelPath: MODEL_FULL, goodArtifactPath: goodCopy,
      durationMs: 10000, patronCodes, copyCodes,
    });
    out.loginStorm = await load.loginStorm({ base: TEST_BASE, n: 80 });

    out.invariants = await load.checkInvariants(pool, { borrowLimit, enabled: borrowLimitEnabled });
    const [[{ n: openLoans }]] = await pool.query('SELECT COUNT(*) AS n FROM Loans WHERE returnAt IS NULL');
    out.retries = load.circulationCounter.retries;
    out.openLoansAfter = Number(openLoans);
    const [[{ n: logsAfter }]] = await pool.query("SELECT COUNT(*) AS n FROM Logs WHERE action IN ('checkout','return')");
    out.logs = { added: Number(logsAfter) - Number(logsBefore), okCirculations: load.circulationCounter.ok };

    const defects = (out.sameCopyRace.defects || 0) + (out.limitRace.defects || 0) + out.modelSwap.defects + out.loginStorm.defects
      + Object.values(out.mixed.perEndpoint).reduce((s, e) => s + (e.byClass.defect || 0), 0);
    out.checks = {
      sameCopyExactlyOne: out.sameCopyRace.successes === 1,
      limitExactlyBorrowLimit: borrowLimitEnabled ? out.limitRace.successes === borrowLimit : true,
      invariantsClean: Object.values(out.invariants).every((a) => a.length === 0),
      logsMatchSuccesses: out.logs.added === out.logs.okCirculations,
      noDefects: defects === 0,
      noStuckLoans: out.openLoansAfter === 0 && out.mixed.successes.checkout === out.mixed.successes.return,
      modelFallbackObserved: out.modelSwapProbe.ok,
    };
    out.defects = defects;
    fs.mkdirSync(RESULTS_DIR, { recursive: true });
    fs.writeFileSync(path.join(RESULTS_DIR, `load-${vus}.json`), JSON.stringify(out, null, 2));
    console.log(JSON.stringify({ vus, checks: out.checks, defects, race: [out.sameCopyRace.successes, out.limitRace.successes], logs: out.logs, loginStorm: out.loginStorm.byStatus, swap: out.modelSwap.byClass,
      mixed: Object.fromEntries(Object.entries(out.mixed.perEndpoint).map(([k, v]) => [k, `${JSON.stringify(v.byClass)} p95=${v.p95.toFixed(0)}ms`])), defectSamples: out.mixed.defectSamples.slice(0, 3) }, null, 2));
    if (defects > 0 && api.log) console.log('--- test API log (tail) ---\n' + api.log().split('\n').filter((l) => /unexpected|error|Error|deadlock|Deadlock/.test(l)).slice(-15).join('\n'));
    if (Object.values(out.checks).some((c) => !c)) process.exitCode = 1;
  } finally {
    await api.stop();
    await pool.end();
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
