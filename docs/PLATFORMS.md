# Free hosting options, component by component

A catalogue of where each piece of this system can run for $0, and an honest list of what cannot.
Limits below were checked in **December 2026**; free tiers change often and without notice, so
re-check the provider's pricing page before committing to one.

See [DEPLOY-FREE.md](DEPLOY-FREE.md) for the step-by-step setup of the recommended stack.

## The one fact that decides everything

**The ML model does not need a Python host to serve predictions.** `server/ml/model.js` reads
`server/ml/artifacts/model.json` and computes the dot product in plain JavaScript, inside the Express
process. Python (`implicit`, `numpy`, `scipy`) is needed only by `ml/train.py`, which is an offline
batch job.

So the "ML component" splits in two, and only one half needs a home:

| | Needs its own host? | Why |
|---|---|---|
| ML **serving** | No | It is a few dozen lines of JavaScript already inside the API (`recommendWithModel`) |
| ML **training** | Yes, but only for minutes a week | Batch job: export loans → fit ALS → write `model.json` |

That is what makes a free deployment possible. Most free PaaS tiers would choke on a Python service
holding a model in memory; none of them choke on a JSON file.

## Frontend — static React build

`npm run build` produces `client/dist`, which is static files. Every option below is genuinely free
and none of them sleep.

| Platform | Free allowance | Verdict |
|---|---|---|
| **Cloudflare Pages** | Unlimited bandwidth, 500 builds/month | Best bandwidth of any free tier. Use this if the frontend is on its own host |
| **Vercel** (Hobby) | 100 GB bandwidth/month, auto-detected Vite | Easiest. `client/vercel.json` already has the SPA rewrite |
| **Netlify** (Free) | 100 GB/month, 300 build minutes | Equivalent to Vercel |
| **Render** (Static Site) | 100 GB/month, no sleep | Pairs naturally with the Render API |
| **GitHub Pages** | 1 GB site, ~100 GB/month soft | Public repos only; no SPA rewrite without a 404.html hack |

**For this system:** you do not strictly need a frontend host at all — `server/app.js` already serves
`client/dist` from the API. Splitting it out only buys a faster first paint, because the API is the
thing that cold-starts.

## Backend — Express 5 / Node

| Platform | Free allowance | Verdict |
|---|---|---|
| **Render** (Free Web Service) | 512 MB RAM, 750 instance-hours/month, sleeps after **15 min** idle (~50 s cold start) | **Recommended.** `render.yaml` is already in the repo |
| **Koyeb** (Free) | 1 service, sleeps after ~1 h idle | Usable, but Koyeb was acquired by Mistral AI in Feb 2026 — treat its free tier as uncertain |
| **Hugging Face Spaces** (Docker) | 2 vCPU, 16 GB RAM, 50 GB ephemeral disk, sleeps after 48 h | By far the most generous specs. Built for ML demos, not web apps; the URL and UI are awkward for a library system |
| **Oracle Cloud Always Free** (VM) | 2 ARM cores, 12 GB RAM, 200 GB disk, always on | Most capable, but needs a **real credit card**, Linux administration, and it reclaims instances it judges idle |
| **Cloudflare Workers** | 100k requests/day, 10 ms CPU per request | Express 5 does **not** run here. Would need a rewrite to Hono — not worth it for this app |
| **Fly.io** | No durable free tier; one-time $5 trial credit | Not free |
| **Railway** | One-time $5 trial credit, no free plan | Not free |
| **Heroku, Glitch, Cyclic** | Free tiers removed / shut down | Ignore any tutorial that recommends them |

**Budget warning:** Render's 750 instance-hours against a ~730-hour month means **one** always-awake
free service, and nothing left over. Do not deploy a second free Render service.

## Database — MySQL

This is the tightest constraint in the whole stack, because you specifically need MySQL.

| Platform | Free allowance | Verdict |
|---|---|---|
| **TiDB Cloud Starter** | 5 GiB row storage, 50M request units/month, **TLS required**, no managed backups | **Recommended.** MySQL wire-compatible, permanent, no credit card. The 5 instances/org limit is irrelevant here |
| **Oracle MySQL HeatWave** (Always Free) | 1 standalone system, 50 GB + 50 GB backup | Real MySQL with real backups — but needs a credit card and is locked to your home region |
| **Aiven** (Free) | Covers Kafka, PostgreSQL, OpenSearch, Valkey — **not MySQL** | MySQL is a *paid* Developer tier. Guides claiming free Aiven MySQL are out of date |
| **PlanetScale** | Free tier discontinued | Paid |
| **db4free.net** | 500 MB, MySQL 8 | Explicitly dev-only: no backups, may be deleted. A last resort for a 10-minute demo |
| **Neon, Supabase** | Generous free tiers, but **PostgreSQL** | Would require porting every query. Not worth it for a thesis deadline |

**Why TiDB over a real MySQL free tier:** TiDB is a protocol-compatible clone, not MySQL. It accepts
this schema unchanged, and two behaviours still differ from the LAN MariaDB — neither breaks the app,
but both are worth knowing:

- **Collation.** TiDB defaults `utf8mb4` to `utf8mb4_bin` (case-sensitive); MariaDB defaults to
  `utf8mb4_general_ci` (case-insensitive). Without a fix, `WHERE username = ?` becomes case-sensitive
  in production and `UNIQUE(username)` starts accepting `Admin` next to `admin`. `server/db/schema.sql`
  now pins `COLLATE=utf8mb4_general_ci` on every table, so both behave identically.
- **Gap locks.** TiDB has no gap locking, and this system generates patron and copy codes with
  `SELECT MAX(...) ... FOR UPDATE`, which relies on it to serialise. Two simultaneous registrations can
  read the same maximum; the `UNIQUE` constraints turn that into a retryable duplicate-key error rather
  than corrupt data. With one desk in use it never happens. If several staff register patrons at the
  same instant, Oracle MySQL HeatWave behaves exactly like the LAN MariaDB.

Two things that are **not** a problem, contrary to the usual warnings:

- `FOREIGN KEY` **is** enforced on TiDB from v6.6.0 (GA in v8.5.0), and TiDB Cloud Starter runs 8.x.
- `CHECK` constraints are parsed but **disabled by default** (`tidb_enable_check_constraint = OFF`).
  That is harmless here: `Users.role` is only ever inserted as a hardcoded `'staff'`, and
  `BookCopies.condition` is validated in `copies.routes.js` before the update. Nothing depends on the
  database rejecting those values.

## ML training — Python, minutes per week

| Platform | Free allowance | Verdict |
|---|---|---|
| **GitHub Actions** | 2,000 min/month private repo, **unlimited for public repos** | **Recommended.** Already wired up in `.github/workflows/train-recommender.yml`. Training takes ~1 min |
| **Hugging Face Spaces** (CPU Basic) | 2 vCPU, 16 GB RAM | Works, but scheduling a one-off batch job there is clumsy compared with CI |
| **Oracle Cloud Always Free** (VM) | Full root shell | Lets you set `ML_AUTO_TRAIN=1` and train in-process, exactly like the LAN setup |
| **Google Colab** | Free GPU/CPU sessions | Interactive only. No cron, sessions die. Fine for a one-off experiment, useless as automation |
| **Render / Koyeb / Fly** | Run Python in a Docker image | **Avoid.** Ephemeral disk means the trained `model.json` is destroyed on the next deploy |

**Why CI wins:** the artifact is a file in the repository. Training in CI and committing it means the
new model ships through the same path as a code change, and the host needs neither Python nor a
persistent disk.

## Object storage — book covers and avatars

Currently images are base64 data URLs inside MySQL `LONGTEXT` columns, resized client-side to 400 px
JPEG (~150 KB each). That is fine at 5 GiB — roughly 35,000 covers — but it spends database storage
and request units on bytes.

| Platform | Free allowance | Verdict |
|---|---|---|
| **Cloudflare R2** | 10 GB storage, **zero egress fees** | Best free object storage. Needs a code change to use |
| **Backblaze B2** | 10 GB storage | Similar; egress is metered |
| **Supabase Storage** | 1 GB | Small, and ties you to another account |
| **Oracle Object Storage** | 20 GB | Only if you already have an Oracle account |

**Not needed at this scale.** Leave images in the database; revisit only if you pass a few thousand
titles with real covers.

## Scheduled jobs, monitoring, and mail

| Need | Free option | Notes |
|---|---|---|
| Keep the API awake | **cron-job.org** (1-min granularity), **UptimeRobot** (5-min) | Ping `/api/health`, not `/api/health/deep` — the deep one spends a request unit |
| Uptime alerts | UptimeRobot (50 monitors), Better Stack | Free tiers are enough |
| Retraining schedule | GitHub Actions `cron` | Already configured, Mondays 03:00 UTC |
| Transactional email | Resend (~3k/month), Brevo (~300/day), Oracle Email Delivery (3,000/month) | **Not used by this system today** — no code sends mail |

## Three complete stacks that work

**A. Simplest (recommended, no credit card)**
Render free web service (API + client) + TiDB Cloud Starter + GitHub Actions. Two accounts, one URL,
$0. Documented in [DEPLOY-FREE.md](DEPLOY-FREE.md).

**B. Best frontend performance (no credit card)**
Cloudflare Pages or Vercel (client) + Render (API) + TiDB + GitHub Actions. The frontend never
cold-starts; only API calls wait. Set `VITE_API_URL` and `CORS_ORIGIN`.

**C. Most capable (credit card required)**
Oracle Cloud Always Free VM: MySQL HeatWave + Node + Python on one always-on box, Nginx and Let's
Encrypt in front. Genuinely 24/7 with no sleep and no request-unit metering, and it is the only free
option where `ML_AUTO_TRAIN=1` behaves like the LAN deployment. Cost: you administer Linux, and Oracle
reclaims instances whose CPU, network and memory all stay under 20% over a 7-day window.

## What cannot be deployed for free

Being straight about this matters more than the list above.

### Hard limits of free tiers

1. **Always-on uptime with no cold start.** Every free PaaS sleeps: Render 15 min, Koyeb ~1 h, HF
   Spaces 48 h. A pinger mitigates it, but you are relying on an external cron and a provider's
   goodwill. No free tier offers an SLA. **If the library will actually depend on this during
   opening hours, that is the point where you pay** — Render's cheapest paid instance (about
   $7/month) removes the sleep entirely.
2. **The Python trainer on a persistent disk.** Free containers have ephemeral filesystems. Solved
   here by moving training to CI, but it means retraining is never in-process.
3. **Managed MySQL backups with a restore guarantee.** TiDB's free Starter tier is not a backup
   service. `server/scripts/backup.js` — which dumps the database, restores it into a scratch schema
   and compares row counts — needs `mysqldump`, a writable disk, and a host to run on. **It cannot run
   on Render free.** Patron records would need a periodic `mysqldump` from your own machine, or the
   Oracle VM.
4. **More than 5 GiB of image data.** Base64 covers live in the database. Past that ceiling TiDB
   refuses new connections until the month resets. Object storage is the escape hatch, and it is free,
   but it is a code change.
5. **A second free backend.** 750 instance-hours is one always-awake service. A staging environment
   alongside production does not fit.
6. **Fixed IPs, private networking, VPC peering.** Paid on every provider listed.
7. **Real concurrency guarantees.** TiDB's lack of gap locks (above) plus connection caps of a few
   dozen mean this is sized for one library, not for a campus-wide rollout.

### Things in this repo that simply do not belong in the cloud

- **`deploy/install-tasks.ps1` and `deploy/start-library.ps1`** — Windows scheduled tasks and XAMPP
  process management. Meaningless on Linux. Use the platform's own start command.
- **`TLS_CERT_FILE` / `TLS_KEY_FILE`** — the API serving HTTPS itself. Unnecessary when Render or
  Cloudflare terminates TLS in front of you, and it would fight their proxy.
- **`npm run harden`** — creates a limited MySQL account and grants on `localhost`. Managed databases
  manage their own users; use the provider's console.
- **`npm run check:deploy`** — probes `127.0.0.1:4000`, the XAMPP layout. Use `/api/health/deep`
  instead.

### Not free, and not worth pretending otherwise

- **Email at volume.** If you later add due-date reminders, free tiers cap at a few thousand a month.
- **GPU compute.** Not needed — ALS is a CPU algorithm and runs in about a second on this data. Only
  becomes relevant if you replace it with a neural recommender, and no free tier offers a GPU for
  training.
- **Support and SLAs.** Every plan above is best-effort.

## If a free tier disappears

The realistic risk is not the code, it is a provider changing terms. Mitigations, in order of value:

1. **Keep the repository deployable anywhere.** It is plain Node with no platform-specific code —
   `npm run build` and `npm start` work on Fly, Koyeb, Railway, or a VPS.
2. **Export the database monthly.** `mysqldump` to your own disk, per the note in DEPLOY-FREE.md.
   The schema is portable MySQL; only TiDB-specific limits would change.
3. **Do not build on provider SDKs.** Nothing in this codebase calls a vendor API, so migration is
   configuration, not rewriting.
