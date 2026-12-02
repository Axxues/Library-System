-- db/migrate-archive-copies.sql - soft-delete for individual copies. A non-NULL archivedAt retires the copy
-- (hidden from the catalog, cannot be borrowed) while its loan history stays. Run with the admin DB account.
ALTER TABLE BookCopies ADD COLUMN archivedAt DATETIME NULL;
