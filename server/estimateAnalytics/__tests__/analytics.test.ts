import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import {
  ESTIMATE_ANALYTICS_MAX_EVENTS, ESTIMATE_ANALYTICS_SCHEMA_VERSION, ESTIMATE_ANALYTICS_RENDERER_VERSION,
  ESTIMATE_ANALYTICS_DECK_RENDERER_VERSION, estimateAnalyticsBatchSchema, estimateAnalyticsEventSchema,
  estimateAnalyticsSessionSchema, isSupportedEstimateAnalyticsRenderer,
} from "#shared/estimate-analytics.js";
import { acceptSessionEvents } from "../events.js";
import {
  createEstimateRevision, createServiceTrackingIds, InvalidServiceTrackingIdError,
  reconcileServiceTrackingIds, servicesWithTrackingIds,
} from "../identity.js";
import { analyticsEnabledForEstimate, analyticsGateHash, signAnalyticsGrant, verifyAnalyticsGrant } from "../proof.js";
import { analyticsDateRange, deriveEstimateInterest } from "../reports.js";
import { fakeBranding, fakeEstimate, fakeEstimateDate, fakeEvent, fakePublishedDeck, fakeService, fakeSessionInput } from "./fixtures.js";

test("event contract bounds collection and rejects arbitrary content", () => {
  const referenceClick = fakeEvent("click", 5_000, { target: "reference", xPct: 20, yPx: 5, contentWidth: 355, contentHeight: 900 });
  assert.equal(estimateAnalyticsEventSchema.safeParse(referenceClick).success, true);
  for (const invalid of [
    { ...referenceClick, href: "https://example.test/?secret=example" },
    { ...referenceClick, xPct: 101 }, { ...referenceClick, yPx: 901 },
    { ...referenceClick, slideKey: "service:123" },
    { ...referenceClick, viewportWidth: 0 }, { ...referenceClick, offsetMs: 3_600_001 },
    { ...referenceClick, type: "sign" },
  ]) assert.equal(estimateAnalyticsEventSchema.safeParse(invalid).success, false);
  const revisionId = randomUUID();
  const session = fakeSessionInput(revisionId);
  assert.equal(estimateAnalyticsSessionSchema.safeParse(session).success, true);
  assert.equal(estimateAnalyticsSessionSchema.safeParse({ ...session, email: "demo@example.test" }).success, false);
  const batch = { schemaVersion: ESTIMATE_ANALYTICS_SCHEMA_VERSION, sessionId: randomUUID(), revisionId, events: [referenceClick] };
  assert.equal(estimateAnalyticsBatchSchema.safeParse(batch).success, true);
  assert.equal(estimateAnalyticsBatchSchema.safeParse({
    ...batch, events: Array.from({ length: ESTIMATE_ANALYTICS_MAX_EVENTS + 1 }, () => referenceClick),
  }).success, false);
});

test("legacy identities are deterministic, survive explicit reorder and disambiguate identical services", () => {
  const first = fakeService();
  const second = fakeService({ title: "Another service", order: 1 });
  const prior = servicesWithTrackingIds(42, [first, second]);
  assert.deepEqual(prior, servicesWithTrackingIds(42, [first, second]));
  assert.notEqual(prior[0].trackingId, servicesWithTrackingIds(43, [first])[0].trackingId);
  assert.deepEqual(reconcileServiceTrackingIds(prior, [second, first]).map((item) => item.trackingId),
    [prior[1].trackingId, prior[0].trackingId]);
  const edited = reconcileServiceTrackingIds(prior, [{ ...prior[1], title: "Edited" }, prior[0]]);
  assert.equal(edited[0].trackingId, prior[1].trackingId);
  const duplicateLegacy = servicesWithTrackingIds(42, [first, { ...first, order: 1 }]);
  assert.notEqual(duplicateLegacy[0].trackingId, duplicateLegacy[1].trackingId);
  const mixed = servicesWithTrackingIds(42, [duplicateLegacy[1], first]);
  assert.equal(mixed[0].trackingId, duplicateLegacy[1].trackingId);
  assert.notEqual(mixed[1].trackingId, mixed[0].trackingId);
  const ambiguous = reconcileServiceTrackingIds(duplicateLegacy, [first])[0];
  assert.ok(!duplicateLegacy.some((item) => item.trackingId === ambiguous.trackingId));
  assert.throws(() => reconcileServiceTrackingIds(prior, [prior[0], prior[0]]), InvalidServiceTrackingIdError);
  assert.throws(() => reconcileServiceTrackingIds(prior, [{ ...first, trackingId: randomUUID() }]), InvalidServiceTrackingIdError);
  assert.notEqual(createServiceTrackingIds(prior)[0].trackingId, prior[0].trackingId);
});

test("revisions pin visible content and omit private quote fields", () => {
  const estimate = fakeEstimate();
  const revision = createEstimateRevision(estimate, fakeBranding);
  assert.deepEqual(revision.slides.map((slide) => slide.kind), ["cover", "about", "service", "closing"]);
  assert.equal(revision.slides[2].key, `service:${revision.snapshot.estimate.services[0].trackingId}`);
  const serialized = JSON.stringify(revision.snapshot);
  assert.ok(!serialized.includes("demo-only"));
  assert.ok(!serialized.includes("Private draft note"));
  const metadataOnly = createEstimateRevision({ ...estimate, slug: "new-url", accessCode: "changed",
    note: "updated note", updatedAt: new Date(3_000) }, fakeBranding);
  assert.equal(metadataOnly.contentHash, revision.contentHash);
  const edited = createEstimateRevision({ ...estimate, services: [{ ...revision.snapshot.estimate.services[0], pricePt: "$600" }] }, fakeBranding);
  assert.notEqual(edited.contentHash, revision.contentHash);
  assert.equal(edited.slides[2].key, revision.slides[2].key);
});

test("published deck revisions freeze visible, translated content and stable slide IDs", () => {
  const estimate = fakeEstimate();
  const deck = fakePublishedDeck();
  const native = createEstimateRevision(estimate, fakeBranding);
  const saved = createEstimateRevision(estimate, fakeBranding, deck);
  assert.equal(native.rendererVersion, ESTIMATE_ANALYTICS_RENDERER_VERSION);
  assert.equal(saved.rendererVersion, ESTIMATE_ANALYTICS_DECK_RENDERER_VERSION);
  assert.equal(isSupportedEstimateAnalyticsRenderer(saved.rendererVersion), true);
  assert.equal(isSupportedEstimateAnalyticsRenderer("estimate-analytics-v1"), false);
  assert.equal(saved.snapshot.estimate.renderer, "slides");
  assert.deepEqual(saved.snapshot.estimate.services, []);
  assert.deepEqual(saved.slides.map(({ kind, index }) => [kind, index]),
    [["about", 0], ["service", 1], ["closing", 2], ["comparison", 3]]);
  assert.equal(saved.slides[1].titlePt, "Criar um site novo");
  assert.match(saved.slides[1].key, /^deck:[0-9a-f-]{36}$/);
  assert.equal(estimateAnalyticsEventSchema.safeParse(fakeEvent("slide_enter", 2_500, {}, saved.slides[1].key)).success, true);
  const serialized = JSON.stringify(saved.snapshot);
  for (const privateValue of ["demo-only", "Private draft note", "Private slide note", "Hidden draft wording", "private-library-key", "Sample website"]) {
    assert.ok(!serialized.includes(privateValue), privateValue);
  }
  assert.ok(serialized.includes("Due on launch"));
  assert.notEqual(saved.contentHash, native.contentHash);
  assert.notEqual(createEstimateRevision({ ...estimate, id: 43 }, fakeBranding, deck).slides[1].key, saved.slides[1].key);
  const privateEdit = fakePublishedDeck();
  privateEdit.slides[2].note = "New private note";
  privateEdit.slides[1].title = { en: "New hidden wording" };
  assert.equal(createEstimateRevision({ ...estimate, services: [] }, fakeBranding, privateEdit).contentHash, saved.contentHash);
  const translated = fakePublishedDeck();
  translated.slides[2].title!.pt = "Desenvolver um novo site";
  const translatedRevision = createEstimateRevision(estimate, fakeBranding, translated);
  assert.notEqual(translatedRevision.contentHash, saved.contentHash);
  assert.equal(translatedRevision.slides[1].key, saved.slides[1].key);
  const reordered = createEstimateRevision(estimate, fakeBranding, { ...deck, slides: [...deck.slides].reverse() });
  assert.notEqual(reordered.contentHash, saved.contentHash);
  assert.deepEqual(reordered.slides.map(({ key }) => key), saved.slides.map(({ key }) => key).reverse());
});

test("analytics remains opt-in and grants are signed, scoped and expiring", () => {
  const secret = "fake-test-secret";
  assert.equal(analyticsEnabledForEstimate(42, {}), false);
  assert.equal(analyticsEnabledForEstimate(42, { ESTIMATE_ANALYTICS_ENABLED: "true", SESSION_SECRET: secret }), false);
  assert.equal(analyticsEnabledForEstimate(42, { ESTIMATE_ANALYTICS_ENABLED: "true", ESTIMATE_ANALYTICS_ESTIMATE_IDS: "42" }), false);
  const env = { ESTIMATE_ANALYTICS_ENABLED: "true", ESTIMATE_ANALYTICS_ESTIMATE_IDS: "17, 42", SESSION_SECRET: secret };
  assert.equal(analyticsEnabledForEstimate(42, env), true);
  assert.equal(analyticsEnabledForEstimate(4, env), false);
  const gateHash = analyticsGateHash(secret, 42, "sample");
  const grant = { estimateId: 42, revisionId: randomUUID(), gateHash, gateVersion: 2, expiresAt: 5_000 };
  const signed = signAnalyticsGrant(secret, grant);
  assert.deepEqual(verifyAnalyticsGrant(secret, signed, 4_999), grant);
  assert.equal(verifyAnalyticsGrant(secret, signed, 5_000), null);
  assert.equal(verifyAnalyticsGrant("other", signed, 0), null);
  assert.equal(verifyAnalyticsGrant(secret, signed + "x", 0), null);
  assert.notEqual(analyticsGateHash(secret, 42, "changed"), gateHash);
  assert.notEqual(analyticsGateHash(secret, 43, "sample"), gateHash);
});

test("qualified opens obey both clocks and heartbeat or overlapping dwell cannot create extra visit time", () => {
  const open = fakeEvent("open", 2_000, {});
  const initial = { openedAt: null, activeSeconds: 0, heartbeatOffsetMs: 0, dwellOffsets: {} };
  const inputs = { prior: initial, alreadyAccepted: new Set<string>(), slideKeys: new Set(["cover"]), now: fakeEstimateDate };
  assert.equal(acceptSessionEvents({ ...inputs, events: [open], elapsedMs: 1_999 }).accepted.length, 0);
  assert.equal(acceptSessionEvents({ ...inputs, events: [{ ...open, offsetMs: 1_999 }], elapsedMs: 2_000 }).accepted.length, 0);
  const heartbeat = fakeEvent("heartbeat", 8_000, { seconds: 40 });
  const events = [open, open, fakeEvent("open", 2_001, {}), heartbeat, heartbeat,
    fakeEvent("dwell", 8_000, { seconds: 9, target: "body" }), fakeEvent("dwell", 8_000, { seconds: 9, target: "price" }),
    fakeEvent("slide_enter", 3_000, {}, "service:unknown"), fakeEvent("heartbeat", 20_000, { seconds: 20 })];
  const result = acceptSessionEvents({ ...inputs, events, elapsedMs: 6_000 });
  assert.equal(result.accepted.length, 4);
  assert.equal(result.duplicates, 3);
  assert.equal(result.state.activeSeconds, 6);
  assert.deepEqual(result.state.dwellOffsets, { body: 8_000, price: 8_000 });
  const repeatedInterval = acceptSessionEvents({
    ...inputs, prior: result.state, elapsedMs: 8_000,
    events: [fakeEvent("heartbeat", 8_000, { seconds: 2 }), fakeEvent("dwell", 8_000, { seconds: 2, target: "price" })],
  });
  assert.equal(repeatedInterval.accepted.length, 0);
});

test("interest gives reasons and distinguishes recent engaged visits from old opens", () => {
  const now = new Date("2026-12-07T12:00:00Z");
  const base = { opens: 2, lastViewedAt: "2026-12-06T12:00:00Z", distinctDays: 1,
    uniqueVisitors: 1, priceDwellSeconds: 0, readToEnd: false, referenceClicks: 0 };
  assert.deepEqual(deriveEstimateInterest({ ...base, opens: 0 }, now), { level: "none", reasons: [] });
  assert.equal(deriveEstimateInterest(base, now).level, "warm");
  assert.deepEqual(deriveEstimateInterest({ ...base, opens: 3, referenceClicks: 1 }, now),
    { level: "hot", reasons: ["reference_click", "many_opens"] });
  assert.deepEqual(deriveEstimateInterest({ ...base, lastViewedAt: "2026-11-30T12:00:00Z", opens: 3 }, now),
    { level: "cold", reasons: ["gone_quiet", "many_opens"] });
  assert.deepEqual(analyticsDateRange({}, now), { from: "2026-09-09", to: "2026-12-07" });
  assert.equal(analyticsDateRange({ from: "2026-12-08" }, now), null);
});
