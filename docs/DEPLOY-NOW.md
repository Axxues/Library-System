# Deploy now: Vercel + Render + TiDB + UptimeRobot

A runbook for the specific stack chosen: **Vercel** (client), **Render** (API), **TiDB Cloud
Starter** (MySQL), **UptimeRobot** (keep-warm), **GitHub Actions** (retraining).

This deployment is a **temporary public instance so clients can use the system now**. The final home is
the library's own PC. That changes the priorities: free-tier limits barely matter, but **getting the
data back out at the end matters a lot** — see Phase 8, and read it before you start, because it
affects one decision you make in Phase 1.

Background on the options is in [PLATFORMS.md](PLATFORMS.md); the general guide is
[DEPLOY-FREE.md](DEPLOY-FREE.md).

## Order matters

Vercel needs the Render URL. Render's CORS needs the Vercel URL. So the order is fixed:

```
TiDB → Render → Vercel → CORS back on Render → UptimeRobot → verify
```

Do not skip ahead. Each phase ends with a check; if a check fails, fix it before continuing.

---

## Phase 1 — Database: TiDB Cloud Starter

### 1.1 Create the instance

1. Go to <https://tidbcloud.com> and sign in with GitHub or Google. No card needed.
2. **Create Cluster** → choose **TiDB Cloud Starter** → compatibility **MySQL**.
3. Region: **Singapore** (`ap-southeast-1`). Keep Render in the same region in Phase 2 — a mismatch
   adds ~200 ms to every query.
4. Name it something you will recognise, e.g. `library-prod`. Create it and wait ~1 minute.

### 1.2 Collect the connection details

Click **Connect** on the cluster overview. Copy these four values into a scratch note:

| What | Looks like | Watch out |
|---|---|---|
| Host | `gateway01.ap-southeast-1.prod.aws.tidbcloud.com` | not the cluster name |
| Port | `4000` | **not** 3306 |
| User | `3pTAoNNegb47Uc8.root` | the random prefix is **part of the username** |
| Password | — | click **Generate password**, copy it immediately |

The prefix is the single most common mistake. If your username has no dot in it, it is wrong.

### 1.3 Create the tables

Run this from the repo, on your own machine. Pick the block that matches your shell — `export` does
**not** work in Windows `cmd`, which is the default terminal on most PCs.

**Windows `cmd`** (the one with the `D:\...>` prompt):

```cmd
cd server
set "DB_HOST=gateway01.ap-southeast-1.prod.aws.tidbcloud.com"
set "DB_PORT=4000"
set "DB_USER=3pTAoNNegb47Uc8.root"
set "DB_PASSWORD=the-generated-password"
set "DB_NAME=librarydb"
set "DB_SSL=required"
node scripts/bootstrap-cloud.js --seed
```

**Git Bash, macOS, Linux:**

```bash
cd server

# TiDB gives every cluster a database called `test`. This guide uses `librarydb`,
# which the script creates if it is missing. Whatever name you pick here must match
# DB_NAME on Render in Phase 2.
export DB_HOST='gateway01.ap-southeast-1.prod.aws.tidbcloud.com'
export DB_PORT=4000
export DB_USER='3pTAoNNegb47Uc8.root'
export DB_PASSWORD='the-generated-password'
export DB_NAME=librarydb
export DB_SSL=required

node scripts/bootstrap-cloud.js --seed
```

**PowerShell:** `$env:DB_HOST='gateway01...'`, one line per variable, then the same `node` command.

Keep the quotes in `set "VAR=value"` — that form stops a trailing space from becoming part of the
value. Do not put spaces around the `=`. Variables set this way live only in that one terminal
window; closing it forgets them.

**The database name must match on both sides.** Whatever you put in `DB_NAME` here, use the identical
string for `DB_NAME` on Render in Phase 2. If they differ, the API connects to a database that does not
exist, the service still reports **Live**, and every sign-in fails — `/api/health/deep` is the only
thing that shows it.

**No `DB_ADMIN_USER` / `DB_ADMIN_PASSWORD` needed.** Those two exist for the library PC, where
`.env` runs as a limited account that may only SELECT/INSERT/UPDATE. On TiDB your `<prefix>.root` user
already has full rights, so the script falls back to `DB_USER` on its own.

**The script reads only your shell environment — it does not load `server/.env`.** That is deliberate:
your local `.env` holds `DB_ADMIN_USER=root` for the library PC, and letting it through made the
migration connect as bare `root`, which TiDB rejects with *"Missing user name prefix"*. So set all six
variables above in the same window before running it.

`--seed` loads the 5 demo books and the two demo accounts, so you have something to click. Drop it if
you would rather start empty.

### Where each value comes from

| Variable | Where to find it |
|---|---|
| `DB_HOST` | TiDB console → your cluster → **Connect** → *Host* |
| `DB_PORT` | same dialog, `4000` (not 3306) |
| `DB_USER` | same dialog — `<prefix>.root`, prefix included |
| `DB_PASSWORD` | **Generate password** in that dialog; it is shown once |
| `DB_NAME` | **you choose this.** Run `SHOW DATABASES;` in the TiDB **SQL Editor** — a fresh cluster has `test` and `information_schema`. Either use `test`, or create your own with `CREATE DATABASE librarydb CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;` |
| `DB_SSL` | always `required` for TiDB |

**Expected output:**

```
target 3pTAoNNegb47Uc8.root@gateway01...:4000/librarydb (ssl: required, pool 25)
schema.sql: 7 statements applied
seed.sql: 5 statements applied
tables: BookCopies, Books, Genres, Loans, Logs, Patrons, Users
rows: 5 books, 2 users, 0 loans
```

If you get `ER_BAD_DB_ERROR`, the script will try to create the database; if that is refused, create
`librarydb` by hand in the TiDB **SQL Editor** and rerun.

### 1.4 Check

```bash
node -e "
const {getPool}=require('./db');
getPool().query('SELECT COUNT(*) n FROM Books').then(([r])=>{console.log('books:',r[0].n);process.exit(0)})
  .catch(e=>{console.error('FAIL',e.code||e.message);process.exit(1)});
"
```

Prints `books: 5`. Phase 1 done.

---

## Phase 2 — API: Render

### 2.1 Create from the blueprint

1. Go to <https://render.com> and sign in **with GitHub**. No card.
2. **New +** → **Blueprint**.
3. Pick the `Library-System` repository. Render reads `render.yaml` and shows one service,
   `library-system`.
4. It prompts for the values marked as secrets. Fill exactly:

| Key | Value |
|---|---|
| `DB_HOST` | the TiDB host |
| `DB_USER` | `<prefix>.root` |
| `DB_PASSWORD` | the TiDB password |
| `DB_NAME` | `librarydb` |
| `CORS_ORIGIN` | **leave empty for now** — Phase 4 sets it |

   `JWT_SECRET` is generated by Render. `DB_SSL=required`, `DB_PORT=4000`, `DB_POOL_SIZE=5`,
   `TRUST_PROXY=1` and `ML_AUTO_TRAIN=0` already come from the blueprint — do not retype them.

5. **Apply**. The build installs the server dependencies only — the client is built by Vercel in
   Phase 3 — so it takes under a minute.

### 2.2 Check — this is the step people skip

Render will say **"Live"** whether or not the database works, because the health check it uses does
not touch the database. Verify properly:

```bash
curl https://library-system-xxxx.onrender.com/api/health/deep
```

- `{"ok":true,"db":"up",...}` → good.
- `503` / `{"db":"down"}` → the database credentials are wrong. Fix `DB_HOST` / `DB_USER` (prefix!) /
  `DB_SSL` in Render → Environment, save, and wait for the redeploy.

Write down the URL. Phase 3 needs it.

> First request after 15 minutes idle takes ~50 s. That is expected; UptimeRobot in Phase 5 fixes it.

---

## Phase 3 — Client: Vercel

### 3.1 Import

1. Go to <https://vercel.com> and sign in with GitHub.
2. **Add New…** → **Project** → import `Library-System`.

   Vercel may show a monorepo screen offering "Import single project" for `client`, `ml` and `server`.
   Pick **`client`**, then immediately correct the Root Directory as described next. Do **not** import
   `server` (Vercel would try to run it as a serverless function; the API lives on Render) or `ml`
   (Python with `implicit`/`numpy`/`scipy` — that belongs in GitHub Actions).

3. **Root Directory: set it to the repository root, not `client`.**

   This matters. Three pages import `../../../shared/policy.json`, which lives outside `client/`.
   Vercel only uploads the Root Directory, so building from `client/` fails with
   `Could not resolve "../../../shared/policy.json"`.

   If Vercel offered you the monorepo screen, it has already set the Root Directory to `client`. Fix it
   in **Settings → Build and Deployment → Root Directory → Edit**, and clear it to `./`.

   The root `vercel.json` then supplies the install command, build command and output directory, so
   nothing else needs configuring:

   | Setting in `vercel.json` | Why |
   |---|---|
   | `installCommand: npm --prefix client ci --include=dev` | Vercel builds with `NODE_ENV=production`, and npm omits devDependencies when it is set. `vite` is one, so without `--include=dev` the build dies at `vite: not found`. |
   | `buildCommand: npm --prefix client run build` | runs the token check, then Vite |
   | `outputDirectory: client/dist` | relative to the repo root |
   | `rewrites` | so `/lookup` and `/desk` survive a refresh |

   Vercel's schema sets `additionalProperties: false`, so `vercel.json` cannot carry `//` comment keys —
   the reasons live here instead.

4. **Framework Preset:** `Other`. Do not pick Vite — `vercel.json` supplies the build, and the Vite
   preset would look for a `vite.config.js` at the root and fail.
5. **Environment Variables** — add this before the first deploy:

   | Name | Value |
   |---|---|
   | `VITE_API_URL` | `https://library-system-xxxx.onrender.com` (the Render URL, no trailing slash) |

   This is baked in **at build time**. Adding or changing it later does nothing until you redeploy.
6. **Deploy**. ~1 minute.

### 3.2 Check

Open the Vercel URL. The login page should render, and signing in should work — which proves the
browser reached the Render API cross-origin.

If the page loads but sign-in says "Cannot reach the API server", `VITE_API_URL` was missing at build
time. Add it and **Redeploy** (Deployments → ⋯ → Redeploy).

---

## Phase 4 — Close CORS on Render

Right now `CORS_ORIGIN` is empty, which means the API accepts requests from any website. The JWT lives
in a header rather than a cookie, so this is not a CSRF hole, but it is worth tightening.

1. Render → the `library-system` service → **Environment**.
2. Set `CORS_ORIGIN` to your Vercel URL, e.g. `https://library-system.vercel.app`. No trailing slash.
3. **Save** — Render redeploys automatically.

If you skip this, everything still works. If you set it wrong, every API call fails with a CORS error
in the browser console and the site looks dead. When in doubt, leave it empty.

---

## Phase 5 — Keep it awake: UptimeRobot

Without this, the first visitor after 15 idle minutes waits ~50 seconds.

1. Sign up at <https://uptimerobot.com> (free, 50 monitors).
2. **Add New Monitor**:
   - Type: **HTTP(s)**
   - Friendly name: `Library API`
   - URL: `https://library-system-xxxx.onrender.com/api/health`
   - Monitoring interval: **5 minutes**
3. Save. Alerts default to your email.

Use `/api/health`, **not** `/api/health/deep` — the deep one runs a query and burns a database request
unit every 5 minutes for no benefit.

**Do not add a second free Render service.** Free web services get 750 instance-hours a month and a
month is ~730 hours, so one always-awake service uses the whole allowance.

---

## Phase 6 — Retraining (optional, will skip)

With a fresh database this will not do anything useful, and that is fine.

1. GitHub repo → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**.
   Add six: `DB_HOST`, `DB_PORT` (`4000`), `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL`
   (`required`).
2. **Actions** → **Train recommender** → **Run workflow**.

It will export the loans, find fewer than 20, and stop with `not enough data yet; keeping the
existing artifact`. That is the guard working. Recommendations stay on the tri-hybrid baseline
(author, genre, co-borrow, popularity) until real circulation exists — which for a short-lived public
instance may never happen. Do not treat this as a fault.

---

## Phase 7 — Verification checklist

Run through this once, in order. Every line should pass before you hand the URL out.

- [ ] `curl https://<api>.onrender.com/api/health/deep` → `{"ok":true,"db":"up"}`
- [ ] Vercel URL loads the login page
- [ ] Sign in as `admin` / `admin123`
- [ ] **Change both passwords** (see below) — do this before sharing the URL
- [ ] Catalog lists the seeded books
- [ ] A book cover image displays (proves `mediaUrl()` follows `VITE_API_URL`)
- [ ] Add a patron, note the generated code (`P-0002`)
- [ ] Check a copy out, then return it
- [ ] Open the patron's recommendations — returns books, no error
- [ ] Reload `/lookup` directly in the address bar — must not 404 (Vercel SPA rewrite)
- [ ] Admin → ML status page loads (it will say training is disabled — correct)
- [ ] UptimeRobot shows the monitor as **Up**

### Change the passwords now

The URL is public. `admin/admin123` is in the seed file and in this document. Until you change it,
anyone who finds the URL owns the data you are about to import into the library's PC.

Sign in as admin → **Profile** (or Settings) → change password. Then sign in as `staff1` /
`staff123` and change that one too. Changing the password also invalidates every issued token, so
anyone already signed in is kicked out.

---

## Phase 8 — Getting the data back to the library PC

This is the part that matters for your plan, and it is easy to leave until it is too late. Do it
**while you still have the credentials**, not on the day you need it.

Book covers and avatars are stored as base64 inside the database, so a database dump carries the
images too. Nothing else needs copying.

### 8.1 Export from TiDB

On any machine with `mysqldump` (your XAMPP install has it):

```bash
mysqldump \
  -h gateway01.ap-southeast-1.prod.aws.tidbcloud.com \
  -P 4000 \
  -u '3pTAoNNegb47Uc8.root' \
  -p \
  --ssl-mode=REQUIRED \
  --single-transaction \
  --skip-lock-tables \
  --no-tablespaces \
  --default-character-set=utf8mb4 \
  librarydb > librarydb-cloud-$(date +%Y%m%d).sql
```

`--single-transaction` and `--skip-lock-tables` matter: TiDB does not support `LOCK TABLES`, and
mysqldump defaults to using it. `--no-tablespaces` avoids a `PROCESS` privilege error.

If your mysqldump is old and rejects `--ssl-mode`, use `--ssl` instead.

Check the file is not empty and contains data:

```bash
grep -c "INSERT INTO" librarydb-cloud-*.sql
```

### 8.2 Import into the library PC

1. Start XAMPP (Apache + MySQL).
2. Open phpMyAdmin → **New** → database name `LibraryDB` → collation `utf8mb4_general_ci` → Create.
3. **Import** → choose the `.sql` file → **Go**.

Or from the command line:

```bash
mysql -u root LibraryDB < librarydb-cloud-20260101.sql
```

The dump contains `CREATE TABLE` statements with the collation already pinned to
`utf8mb4_general_ci`, so the local copy behaves identically to the cloud one.

### 8.3 Retrain the recommender locally

The cloud copy never trained (no Python, no disk). Retrain on the real data once it is local:

```bash
cd server
npm run ml:train
```

This exports the loans, fits ALS, and writes `server/ml/artifacts/model.json`. On the LAN deployment
the API picks it up on the next request.

### 8.4 Switch over

1. On the library PC, follow [DEPLOYMENT.md](DEPLOYMENT.md) as normal — it is unchanged.
2. Build the client **without** `VITE_API_URL` so it talks to its own origin:
   `cd client && npm run build`
3. Once the local install is confirmed working, tear down the cloud side: pause the UptimeRobot
   monitor, suspend the Render service, and delete the TiDB cluster. Leaving them running is free but
   leaves a public door into patron data.

### Keeping both alive instead

If you want the cloud instance to keep serving while the library PC runs too, they will diverge —
two separate databases, no sync. Pick one as the system of record before clients start entering data,
or you will be reconciling duplicates by hand.

---

## What will go wrong, in order of likelihood

| Symptom | Cause | Fix |
|---|---|---|
| Bootstrap fails: `Access denied` | username missing the `<prefix>.` | copy the full user from the Connect dialog |
| Bootstrap fails: `ER_BAD_DB_ERROR` | database does not exist | create `librarydb` in the TiDB SQL Editor |
| Vercel build: `Could not resolve "../../../shared/policy.json"` | Root Directory set to `client` | set it back to the repo root and redeploy |
| Site loads, sign-in fails | `VITE_API_URL` missing at build time | add it, then **Redeploy** |
| Site loads, all API calls fail | `CORS_ORIGIN` set to the wrong origin | fix the URL, or blank it to test |
| Render says Live but nothing works | health check does not test the DB | `curl /api/health/deep` |
| Build fails: `sh: 1: vite: not found` | `NODE_ENV=production` makes npm skip devDependencies | the blueprint's `--include=dev` handles it; if you edited the build command, put it back |
| Vercel: `Invalid request: should NOT have additional property '//'` | `vercel.json` schema sets `additionalProperties: false`, so it cannot hold comment keys | remove any `//` or other unknown keys from `vercel.json` |
| Build fails: `require is not defined` in `tailwind.config.js` | file mixed `export default` with CommonJS `require()` inside a `"type": "module"` package | fixed in `7988a8c` — keep client config files ESM-only |
| Bootstrap connects as `root` instead of `<prefix>.root` | an older script loaded `server/.env` | `git pull` — the migration script no longer reads `.env` |
| Everyone locked out after a few failed logins | `TRUST_PROXY` not set | it is set in `render.yaml`; confirm it in Environment |
| First visit takes ~50 s | instance asleep | UptimeRobot not running yet |
| `train` workflow skips | fewer than 20 loans | expected, see Phase 6 |

## What this costs

$0. Render free web service, TiDB Cloud Starter free (5 GiB, 50M request units/month), Vercel Hobby,
UptimeRobot free, GitHub Actions free. No credit card on any of them.

The only real constraint for a short-lived instance is Render's single always-awake service — which
UptimeRobot will keep fully occupied. Do not add a staging environment alongside it.
