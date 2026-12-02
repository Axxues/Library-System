'use strict';
// Reads LibraryDB_test, evaluates effectiveness, runs ml/evaluate.py, trains MODEL_FULL.
const fs = require('node:fs');
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });
const mysql = require('mysql2/promise');
const { buildTrainingData } = require('../../ml-training-data');
const { TEST_DB, TMP_DIR, RESULTS_DIR, MODEL_FULL, BANNER } = require('./config');
const { evaluateEffectiveness, trainModelFile, runPython, ML_DIR } = require('./effectiveness');

(async () => {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD || '', database: TEST_DB,
  });
  let data;
  try {
    const [patrons] = await conn.query('SELECT id, code FROM Patrons ORDER BY id');
    const [books] = await conn.query('SELECT id, author, genre, title FROM Books ORDER BY id');
    const [loans] = await conn.query('SELECT l.patronId, c.bookId, l.checkoutAt FROM Loans l JOIN BookCopies c ON c.id=l.copyId ORDER BY l.id');
    data = buildTrainingData({ books, patrons, loans });
  } finally {
    await conn.end();
  }
  fs.mkdirSync(RESULTS_DIR, { recursive: true });
  const trainingJson = path.join(TMP_DIR, 'training.json');
  fs.writeFileSync(trainingJson, JSON.stringify(data));

  const report = await evaluateEffectiveness({ data });
  const evalPy = await runPython(['evaluate.py', '--input', trainingJson, '--real'], ML_DIR);
  await trainModelFile(data, MODEL_FULL);

  fs.writeFileSync(path.join(RESULTS_DIR, 'effectiveness.json'), JSON.stringify({ banner: BANNER, ...report }, null, 2));
  fs.writeFileSync(path.join(RESULTS_DIR, 'effectiveness-evaluate-py.txt'), evalPy);
  console.log(JSON.stringify(report.meta));
  console.log('trained', MODEL_FULL);
})().catch((e) => { console.error(e); process.exitCode = 1; });
