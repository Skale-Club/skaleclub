# Native estimate engagement analytics

Status: Implementation complete and validated in `dev` (PR #67). Production publication is authorized through the owner's "zera o git" instruction and tracked in the Journal/release workflow. Detailed collection remains disabled until a separate migration and estimate-cohort rollout. See [the implementation and rollout guide](../estimate-analytics.md).

Baseline: Skale Club `61fab370`, with design reference from Xtimator `bebaea72`.

Original planning estimate: 4–7 focused development days. This document retains
the original scope and sequence; measured implementation and CI evidence are
recorded in the implementation guide and Journal entry SCLB-32.

## Outcome

An admin can see qualified proposal opens, anonymous visits, slide engagement
and website-reference clicks. The admin can compare visits over time and inspect
click and attention views against the revision the visitor actually saw. The
dashboard, visit timeline and both heatmap modes are the baseline delivery.
Outbound alerts are off.

Keep the public proposal, intro, prices and service copy intact. Analytics is
independent of the proposed shared slide system. Scope covers native public
estimate links. Signed documents, native PDF generation, live-sharing tracking,
third-party analytics, paid AI, cursor paths and session replay are out of scope.

## Starting point

- `server/routes/estimates.ts` currently accepts a legacy view POST. The viewer
  calls it once per mount after unlocking and skips it for `?preview`.
- `estimate_views` stores estimate, timestamp and IP. `server/storage.ts` counts
  those rows and returns the latest timestamp. `EstimateListRow.tsx` shows the
  count. The admin Open link currently omits preview mode.
- `EstimateViewer.tsx` uses ordered service JSON plus fixed cover, intro and
  closing slides. Service positions can change and catalog source IDs can repeat.
  The screen includes a per-slide scroller and an independent hidden print deck.
- Reuse Xtimator's client batching and pure derivation patterns from
  `hooks/use-estimate-tracking.ts` and `lib/estimate/analytics/`. Preserve the
  useful click and attention views, with server-side retry deduplication and
  verified access for protected proposals.

## Proposed contracts

### Access and counting

- Resolve identity and access in Express. Reuse `req.session` and the admin
  lookup for internal exclusions. Apply the existing bot and rate-limit patterns
  where suitable. Use request IP for rate limiting and keep it out of new rows.
- On an ungated response or successful access-code verification, grant a
  short-lived signed analytics proof for the estimate and content fingerprint.
  Carry it as a scoped `HttpOnly`, `SameSite` cookie with `Secure` in production.
  The gate metadata response alone grants no proof. Bind the proof to the current
  gate version so an access-code change invalidates prior grants. Validate the
  origin and proof for session creation and every event batch. Keep grants out
  of links, logs and exported analytics. Use the existing signing-secret setup;
  do not create or rotate production credentials as part of the feature.
- Skip preview mode in the client and server handshake, and skip authenticated
  admin traffic regardless of preview parameters. Change admin Open to use a
  preview URL. Reject known bots and automated previews before writing analytics.
- A qualified open is one accepted `open` event per mounted session, after the
  active slide is visible for a short qualification interval. Start with two
  seconds and confirm it with real-device tests. No separate event writer, row
  counter or notification path may create a second open for the same session.
- Return safe no-op responses on excluded traffic. Request failures, blocked
  storage or disabled analytics leave viewing, unlock and print usable.

### Identity, storage and revisions

- Use the site's existing `getStoredVisitorId` / `ensureVisitorId` helpers for an
  anonymous browser UUID where storage is available. Use a per-mount UUID for
  session idempotency and a server-issued session ID bound to proof. Show browser
  and visit counts as separate measures. These identifiers cannot identify a
  person or merge their activity across browsers or devices.
- Add `estimate_analytics_revisions`, `estimate_analytics_sessions`,
  `estimate_analytics_events` and `estimate_analytics_daily` in an additive
  migration. Uniquely identify a
  revision by `(estimate_id, content_fingerprint, renderer_version)` and a session
  by `(estimate_id, client_session_id)`. Each session belongs to one revision.
  Deduplicate batch retries with a client event UUID, unique within the session.
  Enforce one `open` per session at the database boundary. Insert accepted events,
  update the session and increment daily aggregates in one transaction; counters
  advance only for newly accepted events. Do not mirror new opens into the
  legacy `estimate_views` table.
  Enable RLS/restrict table privileges as appropriate for native private tables;
  no anonymous or browser-role reads of sessions, events, snapshots or aggregates.
  Only server-authorized collection and authenticated admin read endpoints access
  these records. Service credentials never reach the browser.
- Hash content rendered by the proposal, in order. Include visible translations
  and layout-relevant branding. Keep access-code changes, analytics and admin-only
  metadata out of the content hash. Keep a separate event schema version for the
  ingestion contract. Analytics writes never update the estimate's `updated_at`.
- Freeze an immutable revision snapshot with the exact public payload served
  before issuing its proof. On a protected estimate, do this only after unlock.
  This preparation does not count as a visit; an analytics-store failure omits
  the descriptor without failing the proposal response. Store the
  compact screen-renderable payload and slide manifest with title, role and key.
  Use reserved keys for cover, intro and closing. Add a server-assigned
  `trackingId` UUID to the service JSON contract. The editor, reorder tools and
  MCP preserve it across edits and reorders. Reject duplicates and IDs that fall
  outside the estimate. Mint a new ID when adding or duplicating a service.
- The legacy adapter assigns deterministic IDs within a saved revision using the
  estimate, canonical service fingerprint and occurrence. Persist this mapping
  in the revision and send it with admin edit data so the next ordinary service
  save can carry those IDs forward. For old callers that omit IDs, reconcile only
  unique exact service matches. Mint fresh IDs for ambiguous matches and limit
  comparisons to the original snapshot. Avoid a bulk content rewrite. Treat
  display order as revision metadata. The client echoes the descriptor it actually
  rendered. Never attach old-page events to the newest content silently. Normal
  content edits preserve an admitted session's original snapshot until its proof
  expires; changing access protection revokes the old grant. Unknown or expired
  proof, missing snapshots or unsupported renderer versions stop affected
  collection/coordinate maps only, never the proposal itself.
- Retain new raw events and visit-level detail for 90 days, subject to owner
  approval at rollout. Retain daily open/time/action aggregates without browser
  or session identifiers to preserve count history after raw-event cleanup.
  Unique-browser counts apply only to retained detail; never sum daily unique
  counts into a lifetime unique count. Keep snapshots while retained detail needs
  them, then remove unreferenced payloads; daily aggregates retain a non-sensitive
  revision key rather than requiring the old content. Rollups must not decrease
  lifetime open counts when raw retention runs.
  Keep existing `estimate_views` history as legacy count and last-open timestamp.
  Historical rows contain no reliable dwell, click or device data.

### Browser event envelope

- Each batch sends schema version, server session ID and event array. Each event
  has a UUID, type, relative monotonic offset and active slide key. Capture language,
  viewport and rendered frame dimensions where needed for overlays. For scrollable
  slides, record content width and height at the time of the click and normalize
  from the content origin, including scroll offset. Aggregate overlays only when
  revision, language and layout bin are compatible.
  The server supplies its received timestamp. Validate row count, size, coordinate
  bounds, elapsed time and enum values before insertion. Cumulative active time
  cannot exceed the session's server-observed elapsed time or the one-hour cap.
- Start with `open`, `slide_enter`, `slide_leave`, `heartbeat`, `scroll_milestone`
  and `click`. Use viewport bins and normalized coordinates relative to the
  rendered slide/content frame. Record a fixed action category for reference CTA
  clicks. Exclude element text, input values and outbound URL query strings.
  Optionally capture a native browser print intent as a separate event.
- Batch every five seconds or at 25 events, with a bounded queue. Retry only
  transient errors with capped backoff, keeping event UUIDs stable. Stop retrying
  on invalid or expired proof. A small `pagehide` flush is best-effort. Cap
  collection to one hour per session.
- Track foreground engagement with visibility plus input or scrolling within the
  previous 60 seconds. Heartbeat every 20 seconds while active. Use the actual
  per-slide scroller. Count settled, visible screen slides only. Exclude incoming
  and outgoing transition overlap, app UI outside the slide, hidden print markup
  and print preview from interaction measurements.
  A section and its nested price/CTA may be visible simultaneously: calculate
  visit duration from the session heartbeat, not by summing overlapping dwell
  totals. Language changes and viewport changes start new layout segments, not
  new visits. Scrolling the admin heatmap must not emit public engagement.

### Proposed API surface

| Endpoint | Responsibility |
| --- | --- |
| `POST /api/estimates/slug/:slug/analytics/session` | Validate access proof and rendered revision; create/reuse a session from the client-mount UUID |
| `POST /api/estimates/slug/:slug/analytics/events` | Validate bounded batches and deduplicate events/opens transactionally |
| `GET /api/estimates/:id/analytics` | Admin-only complete summary and interest reasons for a declared time window |
| `GET /api/estimates/:id/analytics/sessions` | Admin-only cursor-paginated visit timeline |
| `GET /api/estimates/:id/analytics/revisions/:revisionId` | Admin-only immutable snapshot/manifest belonging to that estimate |
| `GET /api/estimates/:id/analytics/heatmap` | Admin-only sampled click points and attention metrics for compatible revision/language/layout filters |

Use no-store responses. Keep unknown/expired/unproved collection and excluded
visits as indistinguishable no-ops; malformed payloads are not retried. Retry
only explicitly transient failures (rate limit/server/network), with fixed event
IDs, bounded queue size/age and backoff. The collector never displays a customer
error or an assumed delivery receipt. Admin failures offer a local retry state.

## Execution phases

### 1. Freeze contracts and close the legacy counting seam

Files: `shared/schema/estimates.ts`, `shared/estimate-analytics.ts`,
`server/routes/estimates.ts`, `server/mcp/tools/estimates.ts`, new additive
`migrations/*_estimate_analytics.sql`, and `server/storage.ts` or a focused
analytics store behind it.

Add the schema, indexes, proof and bounded ingestion behind a server-controlled
flag. Keep legacy counting active while the flag is off. With the flag on,
new clients select detailed tracking once per mount and never also POST a legacy
view. Old cached bundles may continue writing tagged legacy/unqualified opens
through the compatibility route; apply server-side internal/bot/access guards
there as well. Keep legacy and qualified counts distinct, rather than silently
relabeling old rows. Collection failure never triggers a second writer as a
fallback. Rollback affects subsequent visits; detailed events stop immediately
when the server flag is disabled.
Use proposed `ESTIMATE_ANALYTICS_ENABLED=false` with a server-side estimate-ID
allowlist for staged activation; do not ship an unrestricted enabled default.
Add storage tests for the revision fingerprint and ID preservation through API
edits, MCP reorder and legacy ambiguous matches.

Verify with route tests for public, gated, invalid/stale proof, preview, admin,
bot and malformed inputs. Test concurrent duplicate batches and session opens
against disposable PostgreSQL. A retry must yield one visit and one open.

### 2. Instrument the native screen renderer

Depends on phase 1. Files: `client/src/pages/EstimateViewer.tsx`, a new
`client/src/hooks/use-estimate-analytics.ts`, `EstimateServiceSlide.tsx`,
`client/src/components/admin/EstimatesSection.tsx` and `e2e/estimates.e2e.ts`.

Expose the settled active slide through a small estimate adapter and register
reference CTA activation without modifying link behavior. Add local browser
session handling and the bounded queue. Share stable slide IDs with a future
shared slide renderer through the adapter if that work is approved.

Verify with fake clocks and browser tests for foreground and background visits,
gated entry, admin preview, mobile scrolling, fast slide changes, print, and
network failure. Confirm reference links still work with keyboard and popup.

### 3. Expose private engagement details

Depends on phases 1 and 2. Files: `server/lib/estimate-analytics/` for pure
derivation, `server/routes/estimates.ts` for the admin read endpoint,
`client/src/components/admin/estimates/EstimateListRow.tsx` and a new details
sheet component in the same folder.

Open details from the estimate list. Show legacy and measured opens with clear
labels, anonymous sessions, active time, visited slides, reference clicks and
last engagement. Add date, revision, device-size and language filters and an
anonymous visit timeline. Offer click and slide-attention views on the snapshot
with matching dimensions. Group incompatible revisions or viewport bins
separately and show a count and empty state for small samples.
Use SQL aggregation for full summary totals, cursor pagination for visits and a
declared sample limit for click overlays. Display sampled/available point counts;
do not compute summary totals from a silently truncated event window.

Publish deterministic **Hot / Warm / Cold** rules with their reasons, matching
the Xtimator concept without pretending to predict a purchase. Proposed defaults:
no qualified opens = no data; no visit for seven days = cold; otherwise warm,
or hot with at least two distinct strong signals. Signals start as three opens,
visits on two days, two browser IDs, 30 active seconds on price targets, reaching
the final content slide after viewing 80% of content slides, and a reference click.
A single reference click is one signal, not automatic hot status. Recent activity
within 48 hours is a displayed reason rather than a strong signal. Inject time
into tests, translate labels/reasons EN/PT and keep thresholds in one pure module.
Do not add signing, accepted/declined or native PDF workflows to obtain extra
signals; those flows are not part of native estimates today.

Verify pure session derivation on synthetic data and enforce `requireAdmin` on
every analytics read. Exercise the admin sheet and heatmap filters at desktop
and mobile widths. Confirm analytics activity leaves the estimate timestamp intact.

### 4. Roll out and verify

Depends on phase 3. Test the additive migration with development fake data and
confirm indexed query plans for long estimates and large event histories. Use
targeted checks on the Surface and the existing full typecheck, unit, PostgreSQL
and three-browser CI remotely. Preserve existing production deployment and gates.

Before production, document backup and rollback commands and obtain the owner's
explicit approval for migration and rollout. Release with collection disabled.
Enable first for an approved small cohort. Check legacy count parity, proof
failures, event volume and query costs before expanding. Roll back collection by
disabling the flag. Keep additive tables and archived rows for recovery.

## Hard release criteria

- Protected proposals can be measured only after server-verified unlock. Admin,
  preview, bot, hidden and print-only traffic adds no qualified opens.
- Retries and concurrent submits do not create duplicate opens or events.
  Legacy history remains visible with accurate limits on what can be inferred.
- Click and attention views use the original snapshot and recorded display
  context. Reordering slides never moves earlier activity to a different slide.
- Proposal content, permissions and links behave as before when analytics is
  unavailable. Only admins can read events, summaries and snapshots.
- Fake-data end-to-end checks, retention tests and the unchanged full CI pass.
  Production backup, rollback and approval are recorded before activation.

## Execution handoff and effort

| Phase | Deliverable | Estimate | Gate |
| --- | --- | --- | --- |
| 1 | Contract, snapshots/IDs, four tables, proof and ingestion | 1–2 days | API and concurrent PostgreSQL fixtures pass |
| 2 | Active-slide collection and safe legacy cutover | 0.5–1 day | Hidden/idle/print/retry browser scenarios pass |
| 3 | Private summary, timeline, both maps and interest reasons | 1.5–2.5 days | Filters and original-revision projections pass |
| 4 | Retention, performance checks, staged activation and rollback | 0.5–1 day | Full CI and production smoke pass |

Sequence: 1 → 2 → 3 → 4. Treat the rounded total as approximately 4–7 focused
development days, not a delivery promise. Start each implementation task from
current `dev` with a short branch; one worker at a time on the Surface. Keep
architecture/security/production and final verification on the orchestrator.
Assign implementation to the standard lower-cost model and use a separate review
when resources allow. No phase depends on weakening CI or approving the separate
slide-system rewrite. Reserve the actual migration number at implementation time.

End-to-end acceptance fixture: a fake quote is opened twice by browser A and once
by browser B; A dwells on an option, clicks its reference and re-sends a batch;
the owner opens a preview and the quote is then edited/reordered. Each customer
visit stays visible for at least the qualification interval. Expect three
qualified visits, two anonymous browsers, one reference click, no internal open,
and the earlier heatmap still attached to its original revision. Repeat EN/PT,
desktop/phone, gated access and analytics-disabled/network-failure paths.

## Optional after baseline

The current notification system is an outbound dispatcher. If the owner wants
first-open alerts, add an opt-in event and a durable outbox entry with a unique
key per estimate. Derive it from the accepted canonical open transaction and
skip legacy history, duplicate events and internal visits. Require explicit
recipient and channel configuration. Delivery retries reuse the same outbox key.
An unread indicator in the admin dashboard would use new analytics read state.

Before execution, confirm the event schema, the rollout flag and cohort, and
the retention policy for raw events, revisions and daily aggregates. Keep the
alert decision independent of baseline release approval.
