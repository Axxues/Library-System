// server/export-training-data.js — offline exporter: MariaDB -> ml/data/training.json.
// Run with `npm run export:training` from server/; production never invokes this.
const path = require('node:path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const fs = require('node:fs/promises');
const { getPool } = require('./db');
const { buildTrainingData } = require('./ml-training-data');

const OUTPUT_PATH = path.resolve(__dirname, '..', 'ml', 'data', 'training.json');

async function exportTrainingData() {
  const pool = await getPool();
  const [patrons] = await pool.query('SELECT id, code FROM Patrons ORDER BY id');
  const [books] = await pool.query('SELECT id, author, genre, title FROM Books ORDER BY id');
  const [loans] = await pool.query(
    'SELECT l.patronId, c.bookId, l.checkoutAt FROM Loans l JOIN BookCopies c ON c.id = l.copyId ORDER BY l.id'
  );
  const data = buildTrainingData({ books, patrons, loans });
  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await fs.writeFile(OUTPUT_PATH, JSON.stringify(data, null, 2) + '\n', 'utf8');
  return data;
}

module.exports = { exportTrainingData };

if (require.main === module) {
  exportTrainingData()
    .then((data) => {
      console.log(`Wrote ${OUTPUT_PATH}: ${data.patrons.length} patrons, ${data.books.length} books, ${data.loans.length} loans`);
    })
    .catch((err) => {
      console.error('Training-data export failed:', err);
      process.exitCode = 1;
    })
    .finally(async () => {
      await (await getPool()).end();
    });
}
