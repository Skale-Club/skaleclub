import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { after, before, describe, it } from "node:test";
import { ESTIMATE_ANALYTICS_RENDERER_VERSION, estimateAnalyticsBatchSchema, type EstimateAnalyticsBatch } from "#shared/estimate-analytics.js";
import { createEstimateRevision } from "../identity.js";
import { PostgresEstimateAnalyticsStore } from "../postgresStore.js";
import { PostgresEstimateAnalyticsReports } from "../reports.js";
import type { EstimateAnalyticsRevision, GrantScope } from "../store.js";
import { fakeBranding, fakeEstimate, fakeEstimateDate, fakeEvent, fakePublishedDeck, fakeSessionInput } from "./fixtures.js";

function disposableDatabase(): boolean {
  if (process.env.WHITEBOARDS_PG_TEST !== "1") return false;
  try {
    const target = new URL(process.env.DATABASE_URL ?? "");
    const loopback = target.hostname === "127.0.0.1" || target.hostname === "localhost" || target.hostname === "[::1]";
    const disposableName = /(?:^|[-_])test(?:[-_]|$)/.test(target.pathname.slice(1)) ||
      (process.env.CI === "true" && target.pathname === "/postgres");
    return ["postgres:", "postgresql:"].includes(target.protocol) && loopback && disposableName;
  } catch {
    return false;
  }
}

describe("native estimate analytics on disposable PostgreSQL", { skip: !disposableDatabase() }, () => {
  let pool: typeof import("../../db.js").pool;
  let store: PostgresEstimateAnalyticsStore;
  let reports: PostgresEstimateAnalyticsReports;
  let estimate = fakeEstimate();
  const date = { from: "2026-12-01", to: "2026-12-01" };
  let revision: EstimateAnalyticsRevision;
  let scope: GrantScope;

  async function readSourceRowVersion() {
    const { rows } = await pool.query<{ version: string }>("SELECT xmin::text AS version FROM public.estimates WHERE id = $1", [estimate.id]);
    return rows[0].version;
  }

  before(async () => {
    ({ pool } = await import("../../db.js"));
    store = new PostgresEstimateAnalyticsStore(pool);
    reports = new PostgresEstimateAnalyticsReports(pool);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS public.estimates (
        id serial PRIMARY KEY, client_name text NOT NULL, slug text NOT NULL UNIQUE,
        access_code text, services jsonb NOT NULL DEFAULT '[]'::jsonb, updated_at timestamp
      );
      CREATE TABLE IF NOT EXISTS public.estimate_views (
        id serial PRIMARY KEY, estimate_id integer NOT NULL REFERENCES public.estimates(id) ON DELETE CASCADE,
        viewed_at timestamp NOT NULL
      );
    `);
    const migration = await readFile(new URL("../../../supabase/migrations/20261207235900_estimate_analytics.sql", import.meta.url), "utf8");
    await pool.query(migration);
    await pool.query(migration);
    const slug = `estimate-analytics-test-${randomUUID()}`;
    const created = await pool.query<{ id: number }>(
      "INSERT INTO public.estimates (client_name,slug,access_code,services,updated_at) VALUES ($1,$2,$3,$4,$5) RETURNING id",
      [estimate.clientName, slug, estimate.accessCode, JSON.stringify(estimate.services), fakeEstimateDate],
    );
    estimate = { ...estimate, id: created.rows[0].id, slug };
    const prepared = await store.prepareRevision({
      ...createEstimateRevision(estimate, fakeBranding), estimateId: estimate.id, rendererVersion: ESTIMATE_ANALYTICS_RENDERER_VERSION,
    }, fakeEstimateDate, await readSourceRowVersion());
    assert.ok(prepared);
    revision = prepared;
    const originalGate = estimate.accessCode;
    scope = {
      estimateId: estimate.id, revisionId: revision.id, gateVersion: revision.gateVersion,
      gateMatches: (code) => code === originalGate, expiresAt: fakeEstimateDate.getTime() + 60 * 60_000,
    };
  });

  after(async () => {
    if (!pool) return;
    if (estimate.slug.startsWith("estimate-analytics-test-")) {
      await pool.query("DELETE FROM public.estimates WHERE slug = $1", [estimate.slug]);
    }
    await pool.end();
  });

  it("installs four private tables and makes revision preparation idempotent", async () => {
    const { rows } = await pool.query<{ relrowsecurity: boolean; browser_acl: boolean }>(`
      SELECT c.relrowsecurity, EXISTS (
        SELECT 1 FROM aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner))) grants
        LEFT JOIN pg_roles r ON r.oid = grants.grantee
        WHERE grants.grantee = 0 OR r.rolname IN ('anon', 'authenticated')
      ) AS browser_acl
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname IN (
        'estimate_analytics_revisions','estimate_analytics_sessions','estimate_analytics_events','estimate_analytics_daily'
      )
    `);
    assert.equal(rows.length, 4);
    assert.ok(rows.every((row) => row.relrowsecurity && !row.browser_acl));
    const again = await store.prepareRevision({
      ...createEstimateRevision(estimate, fakeBranding), estimateId: estimate.id, rendererVersion: ESTIMATE_ANALYTICS_RENDERER_VERSION,
    }, new Date(fakeEstimateDate.getTime() + 1_000), await readSourceRowVersion());
    assert.equal(again?.id, revision.id);
  });

  it("serializes concurrent opens, rolls back failed batches and preserves exact read totals", async () => {
    const clock = (ms: number) => new Date(fakeEstimateDate.getTime() + ms);
    const input = fakeSessionInput(revision.id);
    const [first, duplicate] = await Promise.all([
      store.admitSession(scope, input, fakeEstimateDate), store.admitSession(scope, input, fakeEstimateDate),
    ]);
    assert.ok(first);
    assert.deepEqual(first, duplicate);
    const sessionId = first.sessionId;
    const batch = (events: EstimateAnalyticsBatch["events"]): EstimateAnalyticsBatch =>
      ({ schemaVersion: 1, revisionId: revision.id, sessionId, events });
    const open = fakeEvent("open", 2_000, {});
    const click = fakeEvent("click", 2_500, {
      target: "reference", xPct: 40, yPx: 120, contentWidth: 370, contentHeight: 800,
    }, revision.slides[2].key);
    assert.deepEqual(await store.appendBatch(scope, batch([open]), clock(1_999)), { accepted: 0, duplicates: 0 });
    await assert.rejects(store.appendBatch(scope, batch([open, { ...click, xPct: -1 }]), clock(3_000)));
    const empty = await reports.summary(estimate.id, date, {}, true, clock(3_000));
    assert.equal(empty.summary.qualifiedOpens, 0);
    assert.deepEqual(empty.perSlide, []);

    const beforeUpdate = (await pool.query<{ updated_at: Date }>("SELECT updated_at FROM public.estimates WHERE id = $1", [estimate.id])).rows[0];
    const [a, b] = await Promise.all([
      store.appendBatch(scope, batch([open, click]), clock(4_000)),
      store.appendBatch(scope, batch([fakeEvent("open", 2_001, {}), click]), clock(4_000)),
    ]);
    assert.equal((a?.accepted ?? 0) + (b?.accepted ?? 0), 2);
    assert.deepEqual(await store.appendBatch(scope, batch([open, click]), clock(5_000)), { accepted: 0, duplicates: 2 });
    await store.appendBatch(scope, batch([
      fakeEvent("heartbeat", 20_000, { seconds: 20 }, revision.slides[2].key),
      fakeEvent("dwell", 20_000, { target: "price", seconds: 20 }, revision.slides[2].key),
    ]), clock(20_000));

    await pool.query("INSERT INTO public.estimate_views (estimate_id,viewed_at) VALUES ($1,$2)", [estimate.id, clock(300)]);
    const summary = await reports.summary(estimate.id, date, {}, true, clock(20_000));
    assert.equal(summary.summary.legacyOpens, 1);
    assert.equal(summary.summary.qualifiedOpens, 1);
    assert.equal(summary.summary.lifetimeQualifiedOpens, 1);
    assert.equal(summary.summary.uniqueVisitors, 1);
    assert.equal(summary.summary.totalActiveSeconds, 20);
    assert.equal(summary.summary.referenceClicks, 1);
    assert.equal(summary.summary.deviceSplit.mobile, 1);
    assert.equal(summary.perSlide.find((slide) => slide.slideKey === click.slideKey)?.priceDwellSeconds, 20);
    assert.equal((await reports.summary(estimate.id, date, { language: "pt-BR" }, true)).summary.qualifiedOpens, 0);
    assert.equal((await reports.summary(estimate.id, date, { viewportWidth: 390, viewportHeight: 800 }, true)).summary.qualifiedOpens, 0);
    assert.equal((await reports.sessions(estimate.id, date, {}, undefined, 1))?.sessions[0]?.referenceClicks, 1);
    const heatmap = await reports.heatmap(estimate.id, date, {
      revisionId: revision.id, viewportWidth: 390, viewportHeight: 844, language: "en", slideKey: click.slideKey,
    });
    assert.equal(heatmap.sampledCount, 1);
    assert.equal(heatmap.totalClicks, 1);
    assert.equal(heatmap.points[0].contentHeight, 800);
    assert.deepEqual(heatmap.viewportWidths, [390]);
    assert.deepEqual(heatmap.viewports, [{ width: 390, height: 844 }]);
    const otherLayout = await reports.heatmap(estimate.id, date, { revisionId: revision.id, viewportWidth: 390, viewportHeight: 800 });
    assert.equal(otherLayout.totalClicks, 0);
    assert.deepEqual(otherLayout.attention, []);
    assert.deepEqual(otherLayout.viewports, [{ width: 390, height: 844 }]);
    const interaction = { language: "pt-BR", viewportWidth: 1150, viewportHeight: 780 } as const;
    const translatedClick = { ...click, id: randomUUID(), offsetMs: 21_000, ...interaction };
    const translatedBatch = batch([translatedClick, { ...translatedClick, id: translatedClick.id.toUpperCase() }]);
    assert.deepEqual(await store.appendBatch(scope, estimateAnalyticsBatchSchema.parse(translatedBatch), clock(22_000)),
      { accepted: 1, duplicates: 1 });
    const matchingFilter = { ...interaction, device: "desktop", slideKey: translatedClick.slideKey } as const;
    const matching = (await reports.summary(estimate.id, date, matchingFilter, true, clock(22_000))).summary;
    assert.equal(matching.countBasis, "event_participation");
    assert.equal(matching.qualifiedOpens, 1);
    assert.equal(matching.uniqueVisitors, 1);
    assert.equal(matching.lastViewedAt, clock(22_000).toISOString());
    assert.equal(matching.referenceClicks, 1);
    assert.deepEqual(matching.deviceSplit, { mobile: 0, tablet: 0, desktop: 1 });
    const matchingTimeline = await reports.sessions(estimate.id, date, matchingFilter);
    assert.equal(matchingTimeline?.sessions.length, 1);
    assert.equal(matchingTimeline?.sessions[0].language, "pt-BR");
    assert.equal(matchingTimeline?.sessions[0].device, "desktop");
    assert.equal(matchingTimeline?.sessions[0].referenceClicks, 1);
    assert.equal(matchingTimeline?.sessions[0].activeSeconds, 0);
    const unmatchedTimeline = await reports.sessions(estimate.id, date, { ...matchingFilter, language: "en" });
    assert.deepEqual(unmatchedTimeline?.sessions, []);
    assert.equal((await reports.summary(estimate.id, date, {}, true)).summary.qualifiedOpens, 1);

    const afterUpdate = (await pool.query<{ updated_at: Date }>("SELECT updated_at FROM public.estimates WHERE id = $1", [estimate.id])).rows[0];
    assert.deepEqual(beforeUpdate, afterUpdate);

    const another = await store.admitSession(scope, fakeSessionInput(revision.id), fakeEstimateDate);
    assert.ok(another);
    await store.appendBatch(scope, { ...batch([fakeEvent("open", 2_000, {})]), sessionId: another.sessionId }, clock(4_000));
    const firstPage = await reports.sessions(estimate.id, date, {}, undefined, 1);
    assert.ok(firstPage?.nextCursor);
    const secondPage = await reports.sessions(estimate.id, date, {}, firstPage.nextCursor, 1);
    assert.equal(secondPage?.nextCursor, null);
    assert.deepEqual(new Set([firstPage.sessions[0].sessionId, secondPage?.sessions[0].sessionId]), new Set([sessionId, another.sessionId]));
    assert.equal(await reports.sessions(estimate.id, date, {}, "invalid"), null);
  });

  it("keeps a content revision usable across edits and revokes an A to B to A gate cycle", async () => {
    const time = new Date(fakeEstimateDate.getTime() + 30_000);
    const oldService = revision.snapshot.estimate.services[0];
    const services = [{ ...oldService, price: "$700" }];
    await pool.query("UPDATE public.estimates SET services = $2 WHERE id = $1", [estimate.id, JSON.stringify(services)]);
    const nextInput = {
      ...createEstimateRevision({ ...estimate, services }, fakeBranding), estimateId: estimate.id,
      rendererVersion: ESTIMATE_ANALYTICS_RENDERER_VERSION,
    };
    const unlockRowVersion = await readSourceRowVersion();
    const next = await store.prepareRevision(nextInput, time, unlockRowVersion);
    assert.ok(next);
    assert.notEqual(next.id, revision.id);
    assert.equal(next.slides[2].key, revision.slides[2].key);
    assert.ok(await store.admitSession(scope, fakeSessionInput(revision.id), time));
    // Normal estimate mutations execute the trigger even when the collection flag is off.
    await pool.query("UPDATE public.estimates SET access_code = $2 WHERE id = $1", [estimate.id, "temporary-test-code"]);
    assert.equal(await store.admitSession(scope, fakeSessionInput(revision.id), time), null);
    await pool.query("UPDATE public.estimates SET access_code = $2 WHERE id = $1", [estimate.id, estimate.accessCode]);
    assert.equal(await store.admitSession(scope, fakeSessionInput(revision.id), time), null);
    assert.equal((await store.findRevision(estimate.id, next.id))?.gateVersion, 2);
    assert.equal(await store.prepareRevision(nextInput, time, unlockRowVersion), null);
    assert.equal((await store.prepareRevision(nextInput, time, await readSourceRowVersion()))?.gateVersion, 2);
  });

  it("prunes expired detailed rows and keeps anonymous daily and legacy counts", async () => {
    const afterRetention = new Date(fakeEstimateDate.getTime() + 91 * 86_400_000);
    await store.prune(afterRetention);
    assert.equal(await store.findRevision(estimate.id, revision.id), null);
    const summary = await reports.summary(estimate.id, date, {}, true, afterRetention);
    assert.equal(summary.summary.uniqueVisitors, 0);
    assert.equal(summary.summary.qualifiedOpens, 2);
    assert.equal(summary.summary.lifetimeQualifiedOpens, 2);
    assert.equal(summary.summary.legacyOpens, 1);
    assert.deepEqual(summary.perSlide, []);
    const contextual = (await reports.summary(estimate.id, date, { language: "pt-BR" }, true, afterRetention)).summary;
    assert.equal(contextual.countBasis, "event_participation");
    assert.equal(contextual.qualifiedOpens, 0);
    assert.equal(contextual.referenceClicks, 0);
    assert.equal(contextual.lifetimeQualifiedOpens, 2);
  });

  it("authorizes published-deck events and derives completion from their ordered manifest", async () => {
    const clock = (ms: number) => new Date(fakeEstimateDate.getTime() + ms);
    const input = createEstimateRevision(estimate, fakeBranding, fakePublishedDeck());
    const deckRevision = await store.prepareRevision({ ...input, estimateId: estimate.id }, clock(0), await readSourceRowVersion());
    assert.ok(deckRevision);
    const deckScope: GrantScope = {
      ...scope, revisionId: deckRevision.id, gateVersion: deckRevision.gateVersion,
    };
    const session = await store.admitSession(deckScope, fakeSessionInput(deckRevision.id), clock(0));
    assert.ok(session);
    const batch = (events: EstimateAnalyticsBatch["events"]): EstimateAnalyticsBatch =>
      ({ schemaVersion: 1, revisionId: deckRevision.id, sessionId: session.sessionId, events });
    const [about, option, earlyClosing, finalComparison] = deckRevision.slides;
    assert.deepEqual(await store.appendBatch(deckScope, batch([
      fakeEvent("open", 2_000, {}, about.key),
      fakeEvent("slide_enter", 3_000, {}, option.key),
      fakeEvent("slide_enter", 4_000, {}, earlyClosing.key),
    ]), clock(4_000)), { accepted: 3, duplicates: 0 });
    const filters = { revisionId: deckRevision.id };
    assert.ok(!(await reports.summary(estimate.id, date, filters, true, clock(4_000))).summary.interest.reasons.includes("read_to_end"));
    assert.deepEqual(await store.appendBatch(deckScope, batch([
      fakeEvent("slide_enter", 5_000, {}, finalComparison.key),
    ]), clock(5_000)), { accepted: 1, duplicates: 0 });
    assert.ok((await reports.summary(estimate.id, date, filters, true, clock(5_000))).summary.interest.reasons.includes("read_to_end"));
  });

  it("cannot prepare or admit an empty analytics revision", async () => {
    const input = createEstimateRevision(estimate, fakeBranding, { version: 1, slides: [] });
    assert.equal(await store.prepareRevision({ ...input, estimateId: estimate.id }, fakeEstimateDate, await readSourceRowVersion()), null);
    const revisionId = randomUUID();
    await pool.query(`
      INSERT INTO public.estimate_analytics_revisions
        (id, estimate_id, content_hash, renderer_version, snapshot, slides, created_at, last_granted_at)
      VALUES ($1, $2, $3, $4, $5, '[]', $6, $6)
    `, [revisionId, estimate.id, input.contentHash, input.rendererVersion, JSON.stringify(input.snapshot), fakeEstimateDate]);
    const emptyScope = { ...scope, revisionId, gateVersion: 0 };
    assert.equal(await store.admitSession(emptyScope, fakeSessionInput(revisionId), fakeEstimateDate), null);
  });
});
