-- db/migrate-genres.sql — a book can carry several genres, stored as a comma-separated list ("Fiction, Fantasy").
ALTER TABLE Books MODIFY genre VARCHAR(255) CHARACTER SET utf8mb4 NOT NULL;
