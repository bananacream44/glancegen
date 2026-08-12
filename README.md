# EC Pipeline (glancegen)

Investment case pipeline tracker for Endurance Capital. Next.js 16 (App Router) + React 19 + Turso (libSQL/SQLite).

> ⚠️ This is a non-standard Next.js version — check `node_modules/next/dist/docs/` before relying on training-data conventions (see `AGENTS.md`).

## What's in this repo

Two features live here:

1. **Pipeline board** (`/board`) — Kanban board tracking investment cases through stages (Idea → At-the-Glance → Deep Dive → 5 Interviews → IC Ready → IC Approved → Building Position → Target Reached → Watchlist/Activated/Exit). See `src/lib/stages.ts` for the stage definitions.
2. **Quick Glance** (`/glance`) — look up a ticker; the app either pulls an existing "Glance" Excel from the firm's Google Drive or builds one from scratch using Yahoo Finance, investing.com, and cafef.vn (VN shareholder data).

Auth is Google OAuth restricted to `@endurance-group.com` (`src/lib/auth.ts`), with a dev-mode credentials fallback when `GOOGLE_CLIENT_ID` isn't set.

## Related but separate: the proxy app

There is empty scaffolding under `src/app/proxy/`, `src/app/api/proxy/`, `src/lib/proxy-*.ts`, and `src/components/proxy/` — **this is legacy from before the shareholder proxy delegation app was split into its own repo.**

The real, working proxy app lives at **[github.com/bananacream44/proxyapp](https://github.com/bananacream44/proxyapp)** (locally at `../ec-proxy` relative to this folder). `start-proxy.sh` in this repo just `cd`s into that sibling project and runs its dev server. Don't try to resurrect the empty folders here — go to that repo instead. It has known dev-only debug routes (`/api/dev*`) that should be removed/gated before any production use.

The `src/lib/proxy-*.ts` files still in *this* repo (proxy-auth, proxy-db, proxy-email, proxy-i18n, proxy-ocr, proxy-pdf, proxy-sign-pdf) and `src/types/proxy.ts` appear to be the original source that `ec-proxy` was forked/copied from — worth diffing against `ec-proxy`'s current versions before deleting, in case either side has drifted ahead. **Not yet done — pick this up if you're continuing this project.**

## Setup

```bash
npm install
cp .env.example .env   # fill in values, see below
npm run dev
```

### Environment variables (`.env`)

| Var | Purpose |
|---|---|
| `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` | Cloud DB for `cases`/`case_history`. Falls back to local file `local.db` if unset (`src/lib/db.ts`). |
| `NEXTAUTH_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Auth (`src/lib/auth.ts`). Without Google creds, dev falls back to a name/email credentials form (still domain-restricted). |

`sync_to_turso.py` and `import_cases.py` are separate one-off scripts (not run by the app) that push case data from a weekly Excel investment review into the DB — they read `TURSO_URL`/`TURSO_TOKEN` (note: different var names than the app itself). Run with those exported in your shell; see `.env.example`.

## Data flow

- `local.db` — default SQLite file when Turso env vars aren't set. Gitignored (contains real data).
- Turso (`ec-pipeline-*.turso.io`) — the cloud DB, shared schema with `local.db`. If deployed, confirm your deploy environment actually sets `TURSO_DATABASE_URL`/`TURSO_AUTH_TOKEN` to this instance.
- `sync_to_turso.py` writes directly to Turso via its HTTP API, bypassing the Next.js app.

## Known gaps (as of this handoff)

- `src/app/api/**` in **this** repo is empty — no `cases`/`glance`/`auth` route handlers exist. The board and glance pages call `fetch("/api/cases")` etc. but nothing serves them yet. This needs to be built (or was lost — no git history predates this commit, so there's no way to recover a prior version from here).
- The Turso auth token was previously hardcoded in `sync_to_turso.py`; it's now read from env vars. **Rotate that token** if you have access to the Turso dashboard — it was sitting in plaintext for a while before this cleanup.
- `src/lib/proxy-*.ts` and `src/types/proxy.ts` are unused by anything in this repo now (no routes call them) — likely dead code left behind after the proxy app moved to `ec-proxy`. Confirm and remove, or move any newer logic over to `ec-proxy` if this copy has diverged.
- Two Korean/legacy subsystems (a "today's songs" music learning app and a `dart_aoi` Korean-DART-filings scraper) were removed from this repo — see git log if you need to resurrect either.

## Original create-next-app instructions

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) with Geist.
