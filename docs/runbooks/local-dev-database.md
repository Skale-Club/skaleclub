# Local development database (home lab)

Since 2026-12-21 the site has a development database of its own. Before that, the only
connection string was the production one, so local work ran on live data.

It is the database `skaleclub_dev` on the home lab's `dev-postgres` container (plain
PostgreSQL 17, shared with the other apps, one role and one database each, stack in
`/DATA/AppData/dev-databases`). It is reachable only from inside the home lab, holds
fictional data only, and can be deleted and rebuilt.

## Configuration

Git-ignored `.env`, already written in `/Workspace/SkaleClub` on the home lab:

```
NODE_ENV=development
DATABASE_URL=postgresql://skaleclub_dev:<password>@dev-postgres:5432/skaleclub_dev
SESSION_SECRET=<random>
PORT=3000
DEV_HOST=0.0.0.0
SITE_URL=http://localhost:3000
APP_URL=http://localhost:3000
```

Never add production keys there. Without provider keys nothing goes out: no e-mail, SMS,
Telegram, AI call or Xphere handoff.

`server/lib/localDevDatabase.ts` recognises this database by host, role and name. Only with
`NODE_ENV=development` on it does the server:

- offer **Enter as the development admin** on `/admin/login` (`POST /api/auth/dev-login`);
- accept `DEV_HOST`, to listen beyond loopback.

Anywhere else, production included, the route does not exist and development binds loopback.

## Commands

```
npm run dev:db-setup              # tables, migration ledger, sample data; safe to repeat
npm run dev:db-setup -- --reset   # empty it and start over
npm run dev
```

The tables come from `scripts/dev-db/baseline.sql`, the structure (no data) of the live
`public` schema after migration `20261207190000`. The older migrations cannot rebuild a
database, because the first tables predate them. Later migrations run normally on top, so a
new SQL file in `supabase/migrations` needs only `npm run dev:db-setup` here.

The live schema still carries leftovers: Xpot's tables and the mandatory `tenant_id` columns
of the retired multi-tenant model (default added by `20261221170000_tenant_id_defaults.sql`).

## Limits

- No file storage: image and video uploads answer "Storage not configured".
- Google and phone sign-in are off; use the development admin.
- Product and service pictures added by the production bootstrap tasks are not there
  (`ENABLE_BOOTSTRAP_TASKS=true` runs those tasks, but the ones that upload images fail).

## Tests on the home lab

The container has 4 GB, and `npm test` starts one process per core, which can run out of
memory: a whole test file then fails with no failing test. Limit it there:

```
DATABASE_URL=postgresql://t:t@127.0.0.1:1/t npx tsx --test --test-concurrency=3 "server/**/*.test.ts" "shared/**/*.test.ts"
```
