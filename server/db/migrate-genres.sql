-- db/migrate-genres.sql — a book can carry several genres, picked from a managed list.
-- Books.genre stays a single column holding a comma-separated list ("Fiction, Fantasy").
ALTER TABLE Books MODIFY genre VARCHAR(255) CHARACTER SET utf8mb4 NOT NULL;

CREATE TABLE IF NOT EXISTS Genres (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(40) CHARACTER SET utf8mb4 NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO Genres (name) VALUES ('Fiction'),('Fantasy'),('Sci-Fi'),('Technology'),('Computer Science'),('Science & Technology'),('History'),('Philosophy'),('Literature'),('Biography'),('General');
