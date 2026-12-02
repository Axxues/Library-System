# Deploying for free (cloud)

The LAN deployment in [DEPLOYMENT.md](DEPLOYMENT.md) needs a Windows PC that stays on. This guide
puts the same system on the public internet for **$0/month**, using only plans that need no credit
card and have no expiry date.

## What actually has to run

Read this before picking a host, because it decides everything else.

| Piece | What it needs | Where it goes |
|---|---|---|
| React client (`client/`) | Static files. `vite build` output only. | Vercel (the shipped blueprint); or the API itself in the single-service variant |
| Express API (`server/`) | Node ≥ 20.19 / 22.12, ~150 MB RAM | Render free web service |
| MySQL (`server/db/schema.sql`) | MySQL-compatible, TLS | TiDB Cloud Starter |
| Recommender **serving** | Nothing extra — `server/ml/model.js` does the dot product in Node | Same process as the API |
| Recommender **training** | Python 3.11 + `implicit`, `numpy`, `scipy` | GitHub Actions |
| Images (covers, avatars) | base64 in MySQL `LONGTEXT`, ~150 KB each after the client resizes | Same database |

**The key point:** Python is only needed to *train*. `server/ml/model.js` reads
`server/ml/artifacts/model.json` and scores it in plain JavaScript, so the API never starts Python.
That is what makes a free host viable — the expensive part of an ML stack is absent from the request
path.

## The stack

```
                    ┌─────────────────────────────┐
  browser ────────► │  Render free web service    │
                    │  node server/index.js       │
                    │  ├── /api/*   Express       │
                    │  ├── /assets  client build  │
                    │  └── /*       index.html    │
                    └──────────┬──────────────────┘
                               │ TLS (DB_SSL=required)
                    ┌──────────▼──────────────────┐
                    │  TiDB Cloud Starter         │
                    │  MySQL-compatible, 5 GiB    │
                    └─────────────────────────────┘
                               ▲
                               │ export loans
                    ┌──────────┴──────────────────┐
                    │  GitHub Actions (weekly)    │
                    │  python ml/train.py         │
                    │  → commits model.json       │
                    │  → triggers a redeploy      │
                    └─────────────────────────────┘
```

One web service, one database, one CI job. The client is served by the API, so there is a single
origin, no CORS, and one URL to hand out.

## Step 0 — Get the current code onto GitHub

Everything below deploys **from the repository**, not from this folder. Check what is actually there
before signing up for anything:

```bash
git status --short | wc -l     # how many files differ from the last commit
git log --oneline -1
```

At the time of writing the working tree is ~66 modified and ~32 untracked source files ahead of
`origin/main`, and the untracked set includes `server/routes/genres.routes.js` and
`server/routes/users.routes.js` — both `require`d by `server/app.js`. Deploying without committing
first would ship the older build (no genres, no staff accounts, no media routes), and committing
`app.js` without those two files would crash the service at boot with `MODULE_NOT_FOUND`.

```bash
git add -A
git commit -m "deploy: cloud-ready config"
git push origin main
```

`.env`, `backups/`, `logs/` and `ml/data/training.json` are already git-ignored, so no secrets or
patron dumps go with it. Confirm with `git status --short` after the commit — it should be clean.

## Step 1 — Database: TiDB Cloud Starter

TiDB speaks the MySQL protocol, so `mysql2` and the existing schema work unchanged. It is the only
free MySQL-compatible host that is both permanent and credit-card free.

1. Sign up at <https://tidbcloud.com> (Google/GitHub login works).
2. **Create Cluster → TiDB Cloud Starter → MySQL-compatible.** Pick the region closest to you
   (Singapore for the Philippines).
3. Wait for it to provision, then click **Connect** and copy:
   - **Host** — looks like `gateway01.ap-southeast-1.prod.aws.tidbcloud.com`
   - **Port** — `4000`
   - **User** — `<prefix>.root`, where `<prefix>` is a random string
   - **Password** — click *Generate password*, then save it
4. Note that TiDB **requires TLS**. That is why `DB_SSL` exists.

Free quota per instance: **5 GiB row storage, 50 million request units per month.** Base64 covers
cost storage, not RUs, so a few thousand books is comfortably inside it.

### Create the tables

Run this from your machine, pointed at TiDB. `schema.sql` opens with `CREATE DATABASE LibraryDB; USE
LibraryDB;`, which cannot run on a managed instance — the bootstrap script drops those two statements
and applies the rest to `DB_NAME`.

```bash
cd server
export DB_HOST=gateway01.ap-southeast-1.prod.aws.tidbcloud.com
export DB_PORT=4000
export DB_USER='<prefix>.root'
export DB_PASSWORD='<password>'
export DB_NAME=librarydb
export DB_SSL=required
export DB_ADMIN_USER="$DB_USER"        # bootstrap needs DDL rights
export DB_ADMIN_PASSWORD="$DB_PASSWORD"

node scripts/bootstrap-cloud.js            # tables only
node scripts/bootstrap-cloud.js --seed     # tables + the 5 demo books
```

`--dry-run` prints the statements without connecting, which is useful when the network is the
suspect.

### Import real records (optional)

If you already have data in the library PC's XAMPP:

```bash
mysqldump -u root LibraryDB --no-create-db --single-transaction > librarydb.sql
mysql -h <tidb-host> -P 4000 -u '<prefix>.root' -p --ssl-mode=REQUIRED librarydb < librarydb.sql
```

Covers are stored inline, so the dump carries the images with it.

## Step 2 — API: Render free web service

The repo already contains `render.yaml`, so Render can read the whole setup from it.

1. Push this repository to GitHub (it is already `github.com/Axxues/Library-System`).
2. Sign up at <https://render.com> with GitHub. No card.
3. **New → Blueprint**, pick the repository. Render finds `render.yaml` and shows one service.
4. It prompts for the values marked `sync: false`:

   | Key | Value |
   |---|---|
   | `DB_HOST` | the TiDB host |
   | `DB_USER` | `<prefix>.root` |
   | `DB_PASSWORD` | the TiDB password |
   | `DB_NAME` | `librarydb` |
   | `CORS_ORIGIN` | leave **empty** (the client is same-origin) |

   `JWT_SECRET` is generated by Render. `DB_SSL=required`, `DB_POOL_SIZE=5`, `TRUST_PROXY=1` and
   `ML_AUTO_TRAIN=0` are already set in the blueprint.
5. **Apply.** The build installs the server dependencies only, so it finishes in under a minute.

You get `https://<name>.onrender.com`, which answers `/api/*`. **It will not serve a website** — the
shipped `render.yaml` is API-only and the client belongs on Vercel. The click-by-click path is
[DEPLOY-NOW.md](DEPLOY-NOW.md). To run the single-service variant instead, add the client build back:

```yaml
buildCommand: npm --prefix server ci && npm --prefix client ci --include=dev && npm --prefix client run build
```

`--include=dev` is not optional: `NODE_ENV=production` is set in the blueprint, npm omits
devDependencies when it is, and `vite` is one.

### Why those four variables matter

- **`DB_SSL=required`** — TiDB rejects plaintext connections. Without it the pool fails at startup.
- **`DB_POOL_SIZE=5`** — the app defaults to 25 connections, which is right for a LAN MariaDB and too
  many for a free tier. Five is enough for a school library.
- **`TRUST_PROXY=1`** — Render terminates TLS and forwards the request. Without this `req.ip` is
  Render's proxy for every visitor, so the login throttle (8 failures per 15 minutes) keys on one
  address and eight bad passwords from anyone lock out every staff member. This is the single most
  likely thing to look like "the site broke by itself".
- **`ML_AUTO_TRAIN=0`** — there is no Python on the free plan and the disk is wiped on every
  redeploy. `server/index.js` probes for a usable trainer at boot and stays quiet when it finds none,
  so this is belt and braces rather than a hard requirement.

### A green deploy does not mean a working database

Render's health check hits `/api/health`, which deliberately does not touch the database so that a
cold instance answers instantly. The consequence: **Render will report the deploy as live even if
`DB_HOST`, `DB_USER` or `DB_SSL` are wrong**, because the pool connects lazily on the first query.
The site will load, the login page will render, and every sign-in will fail with a generic error.

Always run step 3 below after the first deploy. If `/api/health/deep` returns 503 or times out, the
credentials are wrong and Render's dashboard will not tell you.

## Step 3 — Verify

```bash
curl https://<name>.onrender.com/api/health        # {"ok":true,...}
curl https://<name>.onrender.com/api/health/deep   # {"ok":true,"db":"up",...}
```

`/api/health` does not touch the database — it is the liveness probe Render uses, and it has to answer
fast on a cold instance. `/api/health/deep` runs `SELECT 1` and returns 503 when the database is
unreachable, so it is the one to check after changing credentials.

Then sign in and walk the desk: scan a copy, check a book out, return it, open a patron's
recommendations.

## Step 4 — Keep it awake

A Render free service sleeps after **15 minutes without traffic** and takes roughly **50 seconds** to
wake. For a thesis defence that is unacceptable, and it is also what a visitor sees first.

Fix it with a free external pinger hitting the cheap endpoint every 10–14 minutes:

- <https://cron-job.org> — free, 1-minute granularity
- <https://uptimerobot.com> — free, 5-minute checks

Point it at `https://<name>.onrender.com/api/health` (not `/deep`, which spends a database request
unit each time).

**Budget check:** free web services get 750 instance hours per month and a month is ~730 hours, so
one always-awake service just fits. Do not add a second free Render service, or you will run out and
everything stops until the next month.

## Step 5 — Retraining the recommender

Free web hosts cannot run the trainer, so it runs in CI instead. `.github/workflows/train-recommender.yml`
does the whole cycle: export loans from TiDB → `ml/train.py` → commit `model.json` → Render redeploys
with the new artifact.

Add the database connection as repository secrets (**Settings → Secrets and variables → Actions**):

| Secret | Value |
|---|---|
| `DB_HOST` | TiDB host |
| `DB_PORT` | `4000` |
| `DB_USER` | `<prefix>.root` |
| `DB_PASSWORD` | TiDB password |
| `DB_NAME` | `librarydb` |
| `DB_SSL` | `required` |

It runs Mondays 03:00 UTC, and on demand from **Actions → Train recommender → Run workflow**.

The workflow refuses to train below 20 loans / 3 patrons / 5 books, because ALS fitted on almost no
data produces vectors that personalise nobody. Until the library has real circulation the API serves
the tri-hybrid baseline from `server/ml/recommender.js` — author, shared genre, co-borrow and
popularity — which is a perfectly defensible fallback and is what `server/ml/model.js` already does
when the artifact is unusable.

**Committing to `main` triggers a redeploy.** That is the mechanism, not a side effect: the artifact
is a file in the repo, so a new model ships the same way a code change does.

## Optional — split the client onto Vercel

Serving the client from the API is simpler and needs no configuration. The trade-off is that the
first paint waits on the API cold start. If you would rather the frontend always load instantly:

1. Vercel → **Add New → Project** → import the repo → leave **Root Directory** at the **repository
   root**. Do **not** set it to `client`: three pages import `../../../shared/policy.json`, which sits
   above that folder, and Vercel does not upload files above the Root Directory. The root
   `vercel.json` already supplies the install command, build command and output directory, so set
   **Framework Preset** to `Other` and let it do the work.
2. Add environment variable `VITE_API_URL = https://<name>.onrender.com` **before the first build**
   (it is baked in at build time, so redeploy after changing it).
3. On Render set `CORS_ORIGIN = https://<your-app>.vercel.app`.

`client/src/api.js` already reads `VITE_API_URL`, and `client/src/lib/media-url.js` prefixes image
paths with it, so covers and QR images follow the API automatically.

Only the API still cold-starts, so keep the pinger from step 4.

A click-by-click version of this path, including how to get the data back out at the end, is in
[DEPLOY-NOW.md](DEPLOY-NOW.md).

## Costs and limits

| Service | Plan | Limit that will actually bite |
|---|---|---|
| Render | Free web service | Sleeps after 15 min idle; 750 instance hours/month; 512 MB RAM; disk wiped on redeploy |
| TiDB Cloud Starter | Free | 5 GiB storage; 50M RU/month; **requires TLS**; connections capped |
| GitHub Actions | Free | 2,000 min/month private repo (unlimited if public); training takes ~1 min |
| Vercel (optional) | Hobby | 100 GB bandwidth/month; fine for a library |

**RAM:** the API holds one MySQL pool plus the parsed artifact. A 32-factor model over a few thousand
books is a few megabytes. 512 MB is ample; the pool size is what would exhaust it, which is why
`DB_POOL_SIZE=5`.

## Known limitations of this setup

- **No schema rewrite is needed for TiDB.** The DDL in `server/db/schema.sql` applies unchanged, and
  `bootstrap-cloud.js` is the only thing that touches it (dropping `CREATE DATABASE`/`USE`). Two
  behaviours differ from MariaDB and both are already handled: the schema pins
  `COLLATE=utf8mb4_general_ci` so logins stay case-insensitive, and TiDB's disabled `CHECK`
  constraints are harmless because nothing relies on them. See [PLATFORMS.md](PLATFORMS.md) for the
  detail.
- **Concurrent ID generation.** Patron and copy codes are generated with
  `SELECT MAX(...) ... FOR UPDATE`. TiDB does not implement gap locks the way InnoDB does, so two
  simultaneous registrations can both read the same maximum. The `UNIQUE` constraint on
  `Patrons.code` and `BookCopies.copyCode` turns that into a duplicate-key error rather than bad
  data — retry the save. With one desk in use this never happens; it would only matter with several
  staff registering patrons at the same instant.
- **Backups.** `server/scripts/backup.js` shells out to `mysqldump` on the library PC and cannot run
  on Render. TiDB Cloud takes its own backups on paid plans; the free Starter tier is not a backup
  service. If the records matter, run a periodic `mysqldump` from your machine or the GitHub Actions
  job.
- **Ephemeral disk.** Nothing written at runtime survives a redeploy. The app is already stateless —
  images live in the database — so this is only a constraint on the trainer, which is why it moved to
  CI.
- **Demo logins are off in production.** `client/src/pages/Login.jsx` shows one-click admin buttons
  only in development or when built with `VITE_SHOW_DEMO_LOGINS=true`. **Also change the seeded
  passwords** (`admin/admin123`, `staff1/staff123`) before the URL is public — the buttons being
  hidden does not change the passwords.
- **No HTTPS on the database hop is not an option.** TiDB requires TLS, so set `DB_SSL`. Do not set
  `DB_SSL=off` "to fix" a connection error; you will get a clearer error by reading the real one.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Build fails at `npm ci` | lockfile out of sync with `package.json` | run `npm install` in `client/` and `server/`, commit both lockfiles |
| Service starts then crashes | pool cannot connect | check `DB_SSL=required`, `DB_PORT=4000`, and that `DB_USER` includes the `<prefix>.` |
| `ER_BAD_DB_ERROR` | database not created | rerun `node scripts/bootstrap-cloud.js` |
| Login works, then everyone is locked out | `TRUST_PROXY` unset | set `TRUST_PROXY=1` and redeploy |
| Site loads but every API call fails | client built for the wrong origin | if split, set `VITE_API_URL` and rebuild; if single service, leave `CORS_ORIGIN` empty |
| First visit takes ~50 s | free instance asleep | add the keep-warm pinger |
| Recommendations are generic | no usable artifact yet | expected below 20 loans; see step 5 |
| `train` job skipped | not enough loan data | the guard did its job; wait for circulation |
| Admin page says training is disabled | `ML_AUTO_TRAIN=0` | correct — retraining runs in CI, not here |
| Login page has no demo buttons | production build hides them | intended; set `VITE_SHOW_DEMO_LOGINS=true` only for a controlled demo |
| `npm run check:deploy` fails | it probes `127.0.0.1:4000`, the XAMPP layout | not applicable in the cloud; use `/api/health/deep` |
| Database stops accepting connections | monthly RU quota exhausted | wait for the reset, or reduce polling |

## Deploying somewhere else

The same code runs on any Node host. The only requirements are Node ≥ 22.12, a writable temp dir, and
outbound TLS to the database. `render.yaml` is a Render blueprint; Fly.io, Koyeb and Railway read the
same `package.json` scripts (`npm run build`, `npm start`). A single small VM — Oracle Cloud's Always
Free tier gives 2 ARM cores and 12 GB RAM (halved from 4/24 in August 2026, and it needs a real
credit card for identity verification) — would additionally let you run the Python trainer on the
box itself and set `ML_AUTO_TRAIN=1`, at the cost of doing your own Linux administration.

For a full comparison of hosts per component, see [PLATFORMS.md](PLATFORMS.md).
