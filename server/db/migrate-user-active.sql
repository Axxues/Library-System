-- db/migrate-user-active.sql - lets an admin disable a staff account without deleting it.
-- A disabled account cannot sign in and its open sessions stop working. Run with the admin DB account
-- (the API account cannot ALTER).
ALTER TABLE Users ADD COLUMN active TINYINT(1) NOT NULL DEFAULT 1;
