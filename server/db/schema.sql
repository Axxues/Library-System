-- db/schema.sql — consolidated MariaDB 10.11 schema for LibraryDB.
-- Replaces the legacy base schema plus migrate-condition.sql,
-- migrate-condition-note.sql, migrate-cover.sql, migrate-patron-intake.sql
-- and migrate-profile.sql. The migrate-*.sql files remain as historical artifacts.
--
-- COLLATE is pinned on every table on purpose. MariaDB defaults utf8mb4 to
-- utf8mb4_general_ci, which makes `WHERE username = ?` case-insensitive and makes
-- UNIQUE(username) reject 'Admin' next to 'admin'. TiDB defaults utf8mb4 to
-- utf8mb4_bin, which would silently turn logins case-sensitive and let both
-- spellings exist. Naming the collation keeps a managed deployment behaving
-- exactly like the library PC.
CREATE DATABASE IF NOT EXISTS LibraryDB CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
USE LibraryDB;

CREATE TABLE IF NOT EXISTS Users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) CHARACTER SET utf8mb4 UNIQUE NOT NULL,
  hash VARCHAR(200) CHARACTER SET utf8mb4 NOT NULL,
  role VARCHAR(10) CHARACTER SET utf8mb4 NOT NULL,
  CONSTRAINT CK_Users_role CHECK (role IN ('admin','staff')),
  firstName VARCHAR(50) CHARACTER SET utf8mb4,
  middleName VARCHAR(50) CHARACTER SET utf8mb4,
  lastName VARCHAR(50) CHARACTER SET utf8mb4,
  dob DATE,
  email VARCHAR(100) CHARACTER SET utf8mb4,
  phone VARCHAR(30) CHARACTER SET utf8mb4,
  addrStreet VARCHAR(120) CHARACTER SET utf8mb4,
  addrBarangay VARCHAR(80) CHARACTER SET utf8mb4,
  addrCity VARCHAR(80) CHARACTER SET utf8mb4,
  addrProvince VARCHAR(80) CHARACTER SET utf8mb4,
  addrPostal VARCHAR(10) CHARACTER SET utf8mb4,
  avatar LONGTEXT,
  totpSecret VARCHAR(100) CHARACTER SET utf8mb4,
  totpEnabled TINYINT(1) NOT NULL DEFAULT 0,
  accent VARCHAR(7) CHARACTER SET utf8mb4,
  active TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS Patrons (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(20) CHARACTER SET utf8mb4 UNIQUE NOT NULL,
  name VARCHAR(100) CHARACTER SET utf8mb4 NOT NULL,
  contact VARCHAR(100) CHARACTER SET utf8mb4,
  active TINYINT(1) NOT NULL DEFAULT 1,
  firstName VARCHAR(100) CHARACTER SET utf8mb4,
  middleName VARCHAR(100) CHARACTER SET utf8mb4,
  lastName VARCHAR(100) CHARACTER SET utf8mb4,
  email VARCHAR(100) CHARACTER SET utf8mb4,
  contact2 VARCHAR(100) CHARACTER SET utf8mb4,
  addrStreet VARCHAR(100) CHARACTER SET utf8mb4,
  addrBarangay VARCHAR(100) CHARACTER SET utf8mb4,
  addrCity VARCHAR(100) CHARACTER SET utf8mb4,
  addrProvince VARCHAR(100) CHARACTER SET utf8mb4,
  addrPostal VARCHAR(20) CHARACTER SET utf8mb4,
  avatar LONGTEXT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS Books (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) CHARACTER SET utf8mb4 NOT NULL,
  author VARCHAR(100) CHARACTER SET utf8mb4 NOT NULL,
  genre VARCHAR(255) CHARACTER SET utf8mb4 NOT NULL,
  classification VARCHAR(50) CHARACTER SET utf8mb4,
  cover LONGTEXT,
  archivedAt DATETIME NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Managed genre list. Books.genre holds a comma-separated list of these names.
CREATE TABLE IF NOT EXISTS Genres (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(40) CHARACTER SET utf8mb4 NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS BookCopies (
  id INT AUTO_INCREMENT PRIMARY KEY,
  copyCode VARCHAR(20) CHARACTER SET utf8mb4 UNIQUE NOT NULL,
  bookId INT NOT NULL,
  status VARCHAR(10) CHARACTER SET utf8mb4 NOT NULL DEFAULT 'Available',
  CONSTRAINT CK_BookCopies_status CHECK (status IN ('Available','Borrowed')),
  `condition` VARCHAR(10) CHARACTER SET utf8mb4 NOT NULL DEFAULT 'Good',
  CONSTRAINT CK_BookCopies_condition CHECK (`condition` IN ('Good','Worn','Damaged')),
  conditionNote VARCHAR(500) CHARACTER SET utf8mb4 NULL,
  archivedAt DATETIME NULL,
  CONSTRAINT FK_BookCopies_book FOREIGN KEY (bookId) REFERENCES Books(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS Loans (
  id INT AUTO_INCREMENT PRIMARY KEY,
  patronId INT NOT NULL,
  copyId INT NOT NULL,
  checkoutAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  dueAt DATETIME NOT NULL,
  returnAt DATETIME NULL,
  KEY IX_Loans_patron (patronId),
  KEY IX_Loans_copy (copyId),
  CONSTRAINT FK_Loans_patron FOREIGN KEY (patronId) REFERENCES Patrons(id),
  CONSTRAINT FK_Loans_copy FOREIGN KEY (copyId) REFERENCES BookCopies(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE IF NOT EXISTS Logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  `at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  action VARCHAR(50) CHARACTER SET utf8mb4 NOT NULL,
  detail VARCHAR(400) CHARACTER SET utf8mb4,
  ms INT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
