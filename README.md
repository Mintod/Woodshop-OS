# Shop OS

A lean shop-floor operating system for Joy Valley Workshop, built to grow to Maine Bunk Beds, W.A. Mitchell and other facilities. Builders scan a QR code on a bin, machine or location and get the right big-button actions in a couple of seconds: signal an empty bin, take stock, read the setup sheet, report a machine problem, or pull the andon.

This is **Phase 1** from the Shop OS requirements doc: universal QR scanner, two-bin kanban and min/max replenishment, inventory ledger, locations, machines and SOP library, maintenance tickets, andon, one task engine with escalation and notifications, dashboard and TV boards, labels, users/roles, multi-facility data model, audit log, and offline mode. See [docs/REQUIREMENTS_STATUS.md](docs/REQUIREMENTS_STATUS.md) for what is done requirement by requirement, and [docs/DECISIONS.md](docs/DECISIONS.md) for the defaults chosen where the doc left questions open.

## Stack

- Next.js 15 (App Router) + React 19 + TypeScript + Tailwind, installed on tablets as a PWA (no app store)
- PostgreSQL via Prisma 6
- Browser camera scanning (html5-qrcode, native BarcodeDetector where available)
- Web push (VAPID) for phones; in-app inbox for everyone
- Vitest integration tests against a real Postgres

## Run it locally

Needs Node 20+ and PostgreSQL 14+.

```bash
npm install
cp .env.example .env          # then edit DATABASE_URL and SESSION_SECRET
npx prisma migrate deploy     # creates the tables
npm run db:seed               # company, Joy Valley, admin login, demo data
npm run dev                   # http://localhost:3000
```

Demo logins after seeding:

| Who | Office sign-in | Shop tablet PIN |
| --- | --- | --- |
| Admin / shop manager | admin@example.com / changeme123 | 9999 |
| Sam Builder | | 1111 |
| Jo Finisher | | 2222 |
| Max Material (material handler) | material@example.com / changeme123 | 3333 |
| Tess Tech (maintenance) | maint@example.com / changeme123 | 4444 |
| Lee Lead (team lead) | lead@example.com / changeme123 | 5555 |

Demo TV board: `/display/demo-shop-tv`. Set `SEED_DEMO=0` to seed only the admin account, and `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` to choose it.

## Tests

```bash
npm test            # needs Postgres; uses <your database>_test, created fresh each run
npm run typecheck
```

Tests cover the inventory ledger math, kanban state changes, offline replay idempotency, permissions and facility scope, maintenance tickets, andon escalation and task claiming.

## Deploying (recommended setup)

Everything below is done in the browser. No commands need to be run from a computer.

1. **Vercel project**: at [vercel.com/new](https://vercel.com/new), sign in with GitHub and import this repo. Leave the build settings at their defaults. Vercel runs `npm run vercel-build` (`scripts/vercel-build.sh`), which applies database migrations, seeds the first admin (skipped if the database already has data) and builds the app.
2. **Database**: in the Vercel project, open **Storage**, add **Neon** (free plan) and connect it to the project. That sets `DATABASE_URL` and `DATABASE_URL_UNPOOLED` for you. Any other Postgres (Supabase etc.) works too: paste its connection string as `DATABASE_URL`.
3. **Environment variables**: add `SESSION_SECRET` and `CRON_SECRET` (and the VAPID keys if you want phone push alerts) from the table below. Set `SEED_DEMO=0` before the first deploy if you want only the admin account and no demo data.
4. **Deploy**: redeploy once the variables are set. Sign in as `admin@example.com` / `changeme123` and change the password under People right away.
5. **Domain**: the app uses the Vercel production address (`<project>.vercel.app`) for QR codes. If you add your own domain, set `APP_URL` to it **before printing labels**, because every QR code encodes `APP_URL/s/<code>`.
6. **Escalation timer**: something must call `GET /api/cron/escalate` with header `Authorization: Bearer <CRON_SECRET>`. Easiest: add repo secrets `APP_URL` and `CRON_SECRET` on GitHub (Settings > Secrets and variables > Actions) and the included workflow `.github/workflows/escalate.yml` calls it every 5 minutes. For every-minute timing use [cron-job.org](https://cron-job.org) instead. Open dashboards and TV boards also run escalations.

### Environment variables

| Name | What |
| --- | --- |
| `DATABASE_URL` | Postgres connection string (set by the Neon integration) |
| `SESSION_SECRET` | Long random string (`openssl rand -base64 32`). Also keys PIN lookups, so don't change it after PINs are set. |
| `APP_URL` | Public URL, e.g. `https://shop.example.com`. Optional on Vercel (defaults to the production `.vercel.app` address). |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Web push keys from `npm run vapid`; subject is `mailto:you@yourcompany.com` |
| `CRON_SECRET` | Shared secret for the escalation endpoint |

## Setting up the shop

1. Sign in as admin on a laptop. **Settings**: check departments, add work centers (benches, booths), and set who gets each andon category.
2. **People**: add everyone with a 4-6 digit PIN and roles, and put material handlers, maintenance, leads and managers in their responder groups. Print badges from People if you want badge sign-in.
3. **Import** (or add by hand): locations first, then items, machines and people from CSV. Column lists are shown on the Import page.
4. **Kanban**: create a card for each high-use hardware and consumable item, then **Labels → Kanban bins** to print A/B labels on Avery 5163.
5. **Machines**: print machine labels, link SOPs, and mark who is qualified.
   **SOPs**: press **New SOP** to write one or upload a PDF, then **Publish**. Shop managers and admins can publish; leads, maintenance and quality can write and send for review.
6. **Tablets**: open the app URL in Safari or Chrome, Share → *Add to Home Screen*, pick the facility on the sign-in screen once. Builders sign in with their PIN; tablets sign out after 30 idle minutes.
7. **Phones for handlers, techs and leads**: sign in with email, add to Home Screen, then **My tasks → Turn on notifications** (on iPhone, push only works from the Home Screen app, iOS 16.4+).
8. **TVs**: Settings → Shop TV displays → create a link and open it full screen on the TV's browser. Tap the screen once so it can beep on new andons.

Labels print from any browser: choose *actual size / 100%* and no margins.

## Project layout

```
prisma/            schema, migrations (ledger and audit log are append-only via DB triggers), seed
src/lib/           domain logic: inventory ledger, kanban, maintenance, andon, tasks/escalation, SOPs, QR, auth
src/lib/actions.ts the single floor-action dispatcher (online and offline replay, idempotent)
src/app/(app)/     screens (scan, record pages, kanban, inventory, machines, SOPs, tasks, dashboard, settings…)
src/app/display/   kiosk TV boards
public/sw.js       service worker: offline page cache + web push
tests/             Vitest integration tests
```
