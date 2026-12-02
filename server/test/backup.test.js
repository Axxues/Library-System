// Pure helpers of the backup script (dumping and restoring themselves are verified by running it).
const test = require('node:test');
const assert = require('node:assert');
const { backupFileName, filesToPrune, dumpLooksComplete, compareCounts } = require('../scripts/backup');

test('backup files are named by local timestamp and sort chronologically', () => {
  assert.strictEqual(backupFileName(new Date(2026, 11, 3, 2, 5, 9)), 'LibraryDB-20261203-020509.sql');
  assert.ok(backupFileName(new Date(2026, 11, 3, 2, 5, 9)) < backupFileName(new Date(2026, 11, 4, 0, 0, 0)));
});

test('filesToPrune keeps the newest N backups and ignores unrelated files', () => {
  const files = ['LibraryDB-20261201-020000.sql', 'LibraryDB-20261203-020000.sql', 'notes.txt', 'LibraryDB-20261202-020000.sql', 'LibraryDB-20261204-020000.sql'];
  assert.deepStrictEqual(filesToPrune(files, 2).sort(), ['LibraryDB-20261201-020000.sql', 'LibraryDB-20261202-020000.sql']);
  assert.deepStrictEqual(filesToPrune(files, 10), []);
});

test('a dump is complete only if mysqldump wrote its trailer', () => {
  assert.strictEqual(dumpLooksComplete('CREATE TABLE a (...);\n-- Dump completed on 2026-12-03 02:05:09\n'), true);
  assert.strictEqual(dumpLooksComplete('CREATE TABLE a (...);\nINSERT INTO a VALUES (1'), false);
  assert.strictEqual(dumpLooksComplete(''), false);
});

test('compareCounts lists every table whose row count differs', () => {
  assert.deepStrictEqual(compareCounts({ Loans: 5, Books: 2 }, { Loans: 5, Books: 2 }), []);
  assert.deepStrictEqual(compareCounts({ Loans: 5, Books: 2 }, { Loans: 4, Books: 2 }), ['Loans: live 5 vs restored 4']);
  assert.deepStrictEqual(compareCounts({ Loans: 5 }, {}), ['Loans: live 5 vs restored missing']);
});
