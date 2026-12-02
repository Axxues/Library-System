# Deploying the Sto. Tomas Library system (library PC)

> Hosting it on the public internet instead? See [DEPLOY-FREE.md](DEPLOY-FREE.md) for the $0 cloud
> setup. This guide covers the LAN install on the library's own PC.

One Windows PC runs MySQL (XAMPP) and the Node API. The API also serves the website, so staff and
kiosk PCs just open `http://<server-address>:4000/` (kiosk: `/lookup`).

## First-time setup

```powershell
# 1. Dependencies and the website build
cd server ; npm install
cd ..\client ; npm install ; npm run build        # creates client/dist, served by the API

# 2. Database: create LibraryDB from server\db\schema.sql (+ real records), then harden the settings
cd ..\server
npm run harden           # limited MySQL account, random JWT secret, pinned Python; old .env is saved
                         # to %USERPROFILE%\library-env-backup (never inside the repository)

# 3. Start-up and nightly backup tasks (run from a normal PowerShell window)
cd ..
powershell -ExecutionPolicy Bypass -File deploy\install-tasks.ps1
#   add -AtStartup from an *administrator* window to start before anyone signs in

# 4. Confirm
cd server ; npm run check:deploy
```

`npm run check:deploy` prints PASS / WARN / FAIL for: JWT secret, database account, client build,
recommender (Python), backups, HTTPS, the API itself, the kiosk page and the demo accounts.

## What runs where

| Piece | How it starts | Notes |
|---|---|---|
| MySQL (XAMPP) | `deploy\start-library.ps1` starts `mysqld` if port 3306 is closed | Or install it as a Windows service from the XAMPP control panel (administrator) |
| API + website | Scheduled task **Library API** (at sign-in, or at startup with `-AtStartup`) | Restarts itself if it exits; logs in `logs\` (30 days kept) |
| Backup | Scheduled task **Library Backup**, daily 02:00 | `node scripts/backup.js --verify` dumps LibraryDB, restores it into a scratch database, compares row counts, keeps the newest 14 dumps |

Power cut: with `-AtStartup` the system comes back by itself. Without it, someone must sign in to
Windows (consider automatic sign-in for the library account).

## Backups

Dumps are in `backups\` (git-ignored: they contain patron data). **Copy this folder to another
disk or computer regularly**; a backup on the same PC does not survive the PC failing.
Restore: create an empty database, then `mysql -u root LibraryDB < backups\LibraryDB-YYYYMMDD-HHMMSS.sql`.

## Settings (`server\.env`, never committed)

| Key | Purpose |
|---|---|
| `DB_USER` / `DB_PASSWORD` | Limited account used by the API (SELECT, INSERT, UPDATE on LibraryDB only) |
| `DB_ADMIN_USER` / `DB_ADMIN_PASSWORD` | Used only by maintenance scripts (backup, test setup) |
| `JWT_SECRET` | Signs staff logins; changing it signs everyone out |
| `PORT` | API/website port (default 4000) |
| `ML_PYTHON` | Python with `implicit`, `scipy`, `numpy` for recommender retraining |
| `TLS_CERT_FILE` / `TLS_KEY_FILE` | Optional: serve HTTPS (PEM files) |
| `BACKUP_DIR` | Optional backup folder (default `backups\`) |
| `CLIENT_DIST` | Optional path to the built website (default `client\dist`) |

## Known gaps (decide deliberately)

- **Demo accounts**: `admin/admin123` and `staff1/staff123` are still the seeded passwords. The
  one-click demo buttons on the login page are now hidden from production builds (they show only in
  `npm run dev`, or when built with `VITE_SHOW_DEMO_LOGINS=true`). Change both passwords before real
  use.
- **MySQL `root` has no password** (XAMPP default, reachable only from this PC). The API no longer
  uses it. Set a root password in phpMyAdmin if other people use this PC, then update `DB_ADMIN_PASSWORD`.
- **HTTPS is off by default.** Passwords and tokens travel unencrypted on the LAN. To enable it,
  create a certificate (for example with `mkcert`) and set `TLS_CERT_FILE` / `TLS_KEY_FILE`.
- **Real library data** must be imported (the database currently holds only the demo records), and
  the recommender retrained on it.
