# Proposal engagement analytics

Native proposal analytics supports both the legacy proposal and the published shared slide renderer. Collection is off by default. The feature does not change proposal copy, prices, links, access protection or the company introduction.

## Admin use

Open **Admin → Estimates → Analytics** on a proposal. The panel supports English and Portuguese and provides:

- Qualified visits, anonymous browsers, active reading, reference clicks, last visit and lifetime qualified visits.
- Clearly separate legacy views, which cannot establish reading time, devices or clicks.
- Date, saved-version, device and language filters; cursor-paginated anonymous visit history.
- Reading per slide and click/attention maps on the saved proposal version, language and exact recorded viewport.
- Deterministic interest signals with visible reasons. No visits means no data; seven days without a visit means quiet; two strong signals mean strong activity; other recent activity means some activity. Strong signals are three visits, visits on two days, two browsers, 30 seconds on prices, reaching the closing slide after 80% of service slides, or a reference click.

A qualified visit requires two visible seconds. Active reading pauses in hidden tabs, print preview and after 60 seconds without input or scrolling. Collection stops after one hour. Browsers are pseudonymous UUIDs, not identified people. Clearing storage, changing browsers or changing devices changes browser identity. Unique-browser counts apply to retained visit detail, never lifetime totals.

Click overlays are a deterministic sample of at most 300 matching clicks; the panel shows sampled/total counts and drawn/sample counts. Coordinates with different content dimensions are suppressed. The preview retains the original viewport height and scroll container, and can be scrolled. Keyboard activation uses the activated target's centre rather than inventing a pointer location. External fonts/images can change historical geometry; incompatible points remain hidden. Unknown renderer versions suppress coordinate maps rather than attaching them to current content.

Summaries aggregate all matching rows in SQL, independently of the overlay sample. Context filters (language, device, dimensions or slide) count qualified visits that participated in matching retained events; the UI labels this **Visits in this context**. A language switch can therefore appear in both language contexts, once per context, without adding a new canonical open. Unfiltered date/revision totals use durable daily opens. Attention highlights show content, price and reference dwell; these areas overlap and must not be summed into visit duration.

Admin Open uses `?preview=1`. Authenticated admins, previews, known bots and prefetched requests are excluded. Historical-map previews contain no proposal scripts or collector.

## Storage and collection

The additive migration is `supabase/migrations/20261207235900_estimate_analytics.sql`:

| Table | Purpose |
| --- | --- |
| `estimate_analytics_revisions` | Immutable visible content, branding, static copy and ordered stable slide manifest |
| `estimate_analytics_sessions` | One admitted browser mount and its bounded active time |
| `estimate_analytics_events` | Deduplicated structured events, including one canonical open per session |
| `estimate_analytics_daily` | Anonymous daily aggregates that survive raw-detail cleanup |

All four tables have RLS and deny anonymous/browser-role access. Authenticated admin endpoints are the only analytics read API. Public writes require a short-lived signed HttpOnly/SameSite proof issued after an ungated GET or successful server-side unlock, plus a matching Origin. Production cookies are Secure. Proofs use the existing `SESSION_SECRET` and are scoped/named per revision so simultaneous old/new proposal tabs remain independent. An atomic access-code trigger revokes previous grants, including an A→B→A change during collection rollback.

Client event IDs survive bounded retries and final beacons. Every independently delivered batch carries the same canonical open, allowing later delivery to recover a visit after transient network failures. The regular fetch queue is serial; unload sends only one small oldest batch as a best-effort fallback. Session admission, one-open enforcement, event insertion and rollups are transactional. New opens never also enter `estimate_views`, and telemetry never changes the estimate's `updated_at`. Old cached bundles may continue sending guarded legacy views. A mount locks its initial counting method across background refetches. Failure to prepare analytics leaves the proposal available; a detailed collector failure never switches to a second counting path.

Services use server-assigned UUID `trackingId` values. Ordinary editor and MCP edits/reorders preserve them. Legacy rows get deterministic read-time identities without a bulk rewrite; omitted IDs reconcile only against unique exact matches. Ambiguous matches receive new IDs.

Published shared decks use their own deterministic slide keys, derived from the estimate and stable deck slide ID. The server resolves the actual published renderer first, then freezes that exact visible deck and ordered manifest. Hidden slides, editor notes and source metadata are excluded. Deck edits/reorders preserve earlier visits on their original snapshot; old legacy-service positions are never used for a deck. Both `?preview` and `?slides=1` are excluded on the client and server, including an unavailable-deck fallback. Screen, print and archived map use the same pure slide-content adapter.

The analytics renderer version is a compatibility contract separate from a shared slide-deck schema version. Increment `ESTIMATE_ANALYTICS_RENDERER_VERSION` when changing proposal layout or static visible copy. Keep the corresponding historical renderer available, or let unsupported versions show semantic totals without coordinate overlays. Do not silently render old coordinates over a new layout. Date filters use UTC calendar days; displayed timestamps follow the admin browser's locale.

The envelope allows only bounded, enumerated fields. It excludes raw IPs, entered values, arbitrary DOM text, access codes and outbound URL query strings. Request IPs are used only in the existing in-memory throttle. Protected snapshots are never granted from gate metadata alone.

## Server configuration

```dotenv
ESTIMATE_ANALYTICS_ENABLED=false
ESTIMATE_ANALYTICS_ESTIMATE_IDS=
ESTIMATE_ANALYTICS_RETENTION_ENABLED=false
```

Both the enabled flag and an explicit comma-separated estimate-ID cohort are required. An empty cohort collects nothing. A configured existing session signing secret is also required; no new credentials or browser secret are introduced.

Raw events, session detail and unreferenced snapshots expire after 90 days. Anonymous daily aggregates remain. A bounded, advisory-locked retention sweep runs every 15 minutes while collection is enabled for a cohort; the explicit retention flag allows cleanup to continue while collection is off. Each sweep removes at most 1,000 expired sessions and 500 unreferenced snapshots. Large cleanup backlogs can require additional sweeps. Revision keys retained by aggregates do not retain the archived proposal payload.

Outbound first-open alerts are outside the baseline. No SMS, email, Telegram or paid service is enabled. Opt-in recipients/channels and a durable, uniquely keyed outbox would be a separate change.

## Validation and rollout

Development uses fake data. PostgreSQL tests refuse non-loopback connections and require `WHITEBOARDS_PG_TEST=1`; they use a disposable PostgreSQL instance, never the app's database. Full type checks, unit tests, PostgreSQL migration/transaction/RLS tests, build and three-engine browser checks run in existing CI. No CI/deployment gate is changed by this feature.

### Verified implementation — 2026-12-07

The final application tree at `0863c753` passed type checks, 500 unit tests, 24 disposable PostgreSQL tests, build and dependency audit with zero vulnerabilities ([CI evidence](https://github.com/Skale-Club/skaleclub/actions/runs/47964900178)). All 240 browser checks passed across Chromium, Firefox and WebKit, including legacy/deck maps, print exclusion, preview and stopped collection ([browser evidence](https://github.com/Skale-Club/skaleclub/actions/runs/47964900200)). Gitleaks and GitGuardian passed. PR #67 was integrated into `dev` at `05f4b6a6`; its tree was verified identical to the tested feature.

Measured on GitHub Ubuntu 24.04: the main check took 1 min 31 sec; the browser workflow took about 8 min, including a 6 min 38 sec test phase. These workflows run in parallel. Focused helper/HTTP checks took about 20 sec on the Surface using existing dependencies. Production migration and collection activation were not performed.

Production migration and activation are separate from code completion. Before a production step, record the owner's explicit rollout approval, current release SHA and a verified database backup. Keep collection disabled throughout the migration/release. Use the existing native migration runbook and migration runner; do not create a Supabase project or copy production data into development.

Example backup/restore commands for an operator's already-configured PostgreSQL session (credentials stay in the terminal environment):

```powershell
pg_dump --format=custom --file=estimate-analytics-before.dump --dbname=$env:DATABASE_URL
pg_restore --list estimate-analytics-before.dump
# Test restoration into an isolated disposable database before accepting the backup.
pg_restore --exit-on-error --dbname=$env:RESTORE_DATABASE_URL estimate-analytics-before.dump
```

Do not restore over production as an automatic rollback. The additive migration can remain in place when collection is disabled. Apply the one named migration through the existing runner only after reviewing pending migrations, then verify all four private tables, indexes and gate trigger. Avoid running unrelated pending migrations as part of this feature:

```powershell
npm run db:migrate
# Only after approval and backup validation:
npm run db:migrate -- --only=20261207235900_estimate_analytics.sql --apply
```

Enable an explicitly approved small fake/development cohort first. Exercise ungated and gated views, wrong codes, admin preview, browser retry, simultaneous revision tabs, access-code cycling, EN/PT, scrolling, print, reference links and archived maps. Confirm one open per visit, no legacy mirror, stable estimate timestamps, browser-denied tables and rollups surviving retention. Review indexed query plans and event volume before expanding a production cohort.

Rollback: set `ESTIMATE_ANALYTICS_ENABLED=false` and restart/redeploy through the normal pipeline. New collection stops immediately server-side; proposal viewing continues through the legacy-compatible path. Keep retention enabled if cleanup is required. Retain additive storage and daily totals; do not drop tables or revert customer data. Returning to a previous app image is a code rollback and does not require destructive schema rollback.

The release record must distinguish CI validation from actual production migration, activation, query-plan checks and smoke testing. None of those production steps is implied by a green code build.
