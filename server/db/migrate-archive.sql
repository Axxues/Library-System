-- db/migrate-archive.sql - soft-delete for books. A non-NULL archivedAt hides the title from the catalog
-- while keeping its copies and loan history. Run with the admin DB account (the API account cannot ALTER).
ALTER TABLE Books ADD COLUMN archivedAt DATETIME NULL;
