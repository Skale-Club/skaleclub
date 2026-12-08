import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import test, { type TestContext } from "node:test";
import express from "express";
import { storage } from "../../storage.js";
import { registerEstimatesRoutes } from "../../routes/estimates.js";
import { registerEstimateAnalyticsReads, registerEstimateAnalyticsWrites } from "../../routes/estimateAnalytics.js";
import { createEstimateAnalyticsAccess } from "../access.js";
import type { EstimateAnalyticsRevision, EstimateAnalyticsStore, GrantScope, RevisionInput } from "../store.js";
import { ESTIMATE_ANALYTICS_DECK_RENDERER_VERSION, ESTIMATE_ANALYTICS_RENDERER_VERSION, type EstimateAnalyticsBatch, type EstimateAnalyticsDescriptor } from "#shared/estimate-analytics.js";
import type { Deck } from "#shared/slides/schema.js";
import { fakeBranding, fakeEstimate, fakeEstimateDate, fakeEvent, fakePublishedDeck, fakeService, fakeSessionInput } from "./fixtures.js";

const visitorAgent = "Mozilla/5.0 Test Browser";
let testAddress = 0;

async function setup(t: TestContext) {
  let estimate = { ...fakeEstimate(), analyticsRowVersion: "1" };
  let clock = fakeEstimateDate;
  let prepareCount = 0;
  let failPreparation = false;
  let failAppend = false;
  let publishedDeck: Deck | undefined;
  let deckReads = 0;
  let duringBranding: (() => void) | undefined;
  let adminLookup: (id: string) => Promise<boolean> = async (id) => id === "test-admin";
  const env: NodeJS.ProcessEnv = {
    ESTIMATE_ANALYTICS_ENABLED: "true", ESTIMATE_ANALYTICS_ESTIMATE_IDS: String(estimate.id),
    SESSION_SECRET: "fake-signed-grant-secret-only-for-route-tests", NODE_ENV: "production",
  };
  const revisions = new Map<string, EstimateAnalyticsRevision>();
  const legacy: Array<{ id: number; ip?: string }> = [];
  const recorded: EstimateAnalyticsBatch[] = [];
  const store: EstimateAnalyticsStore = {
    async prepareRevision(input: RevisionInput, now: Date, sourceRowVersion: string) {
      prepareCount++;
      if (failPreparation) throw new Error("test store unavailable");
      if (sourceRowVersion !== estimate.analyticsRowVersion) return null;
      const existing = revisions.get(input.contentHash);
      if (existing) return existing;
      const row = { ...input, id: randomUUID(), gateVersion: 0, createdAt: now };
      revisions.set(input.contentHash, row);
      return row;
    },
    async findRevision(id, revision) {
      return [...revisions.values()].find((row) => row.id === revision && row.estimateId === id) ?? null;
    },
    async admitSession(scope: GrantScope, _input, now) {
      const row = await this.findRevision(scope.estimateId, scope.revisionId);
      if (!row || row.gateVersion !== scope.gateVersion || !scope.gateMatches(estimate.accessCode)) return null;
      return { sessionId: randomUUID(), startedAt: now.toISOString(), expiresAt: new Date(scope.expiresAt).toISOString() };
    },
    async appendBatch(scope, input) {
      if (failAppend) throw new Error("test transient write error");
      const row = await this.findRevision(scope.estimateId, scope.revisionId);
      if (!row || row.gateVersion !== scope.gateVersion || !scope.gateMatches(estimate.accessCode)) return null;
      recorded.push(input);
      return { accepted: input.events.length, duplicates: 0 };
    },
    async prune() {},
  };
  const lookup = async (slug: string) => slug === estimate.slug ? estimate : undefined;
  const originalLookup = storage.getEstimateBySlug;
  const originalHistory = storage.recordEstimateView;
  Object.assign(storage, {
    getEstimateBySlug: lookup,
    recordEstimateView: async (id: number, ip?: string) => { legacy.push({ id, ip }); },
  });
  const app = express();
  app.set("trust proxy", "loopback");
  app.use(express.json({ verify(req, _res, body) { req.rawBody = body; } }));
  app.use((req, _res, next) => {
    (req as unknown as { session: object }).session = req.get("x-test-admin") ? { userId: "test-admin" } : {};
    next();
  });
  const now = () => clock;
  const access = createEstimateAnalyticsAccess({
    store, findEstimate: lookup, branding: async () => { duringBranding?.(); return fakeBranding; },
    isAdmin: (id) => adminLookup(id), env: () => env, now,
  });
  registerEstimatesRoutes(app, access, async (_type, id) => {
    assert.equal(id, String(estimate.id));
    deckReads++;
    return publishedDeck ? { deck: publishedDeck, renderer: "slides" } : {};
  });
  registerEstimateAnalyticsWrites(app, { store, access, env: () => env, now, throttle: () => false });
  registerEstimateAnalyticsReads(app);
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const listener = app.listen(0, "127.0.0.1", () => resolve(listener));
  });
  t.after(() => {
    Object.assign(storage, { getEstimateBySlug: originalLookup, recordEstimateView: originalHistory });
    server.closeAllConnections();
    server.close();
  });
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const quote = `${origin}/api/estimates/slug/${estimate.slug}`;
  const visitorHeaders = { "User-Agent": visitorAgent, "X-Forwarded-For": `192.0.2.${++testAddress}` };
  const get = (suffix = "", headers?: Record<string, string>) =>
    fetch(quote + suffix, { headers: { ...visitorHeaders, ...headers } });
  const post = (suffix: string, body: unknown, headers?: Record<string, string>) =>
    fetch(quote + suffix, {
      method: "POST", headers: { "Content-Type": "application/json", ...visitorHeaders, Origin: origin, ...headers },
      body: JSON.stringify(body),
    });

  return {
    get, post, env, legacy, recorded, getPrepareCount: () => prepareCount,
    getDeckReads: () => deckReads,
    getRevision: (id: string) => store.findRevision(estimate.id, id),
    setPublishedDeck: (deck?: Deck) => { publishedDeck = deck; },
    adminGet: (suffix = "") => fetch(`${origin}/api/estimates/${estimate.id}/analytics${suffix}`),
    setEstimate: (patch: Partial<typeof estimate>) => {
      estimate = { ...estimate, ...patch, analyticsRowVersion: String(Number(estimate.analyticsRowVersion) + 1) };
    },
    duringBranding: (callback?: () => void) => { duringBranding = callback; },
    setAdminLookup: (lookup: typeof adminLookup) => { adminLookup = lookup; },
    setClock: (value: Date) => { clock = value; },
    failPreparation: () => { failPreparation = true; },
    failAppend: () => { failAppend = true; },
    rotateGate: (value: string) => {
      estimate = { ...estimate, accessCode: value, analyticsRowVersion: String(Number(estimate.analyticsRowVersion) + 1) };
      for (const row of revisions.values()) row.gateVersion++;
    },
  };
}

function cookie(response: Response, prefix: string) {
  const header = response.headers.getSetCookie().find((value) => value.startsWith(prefix));
  assert.ok(header, prefix);
  return { header, pair: header.split(";", 1)[0] };
}

test("gated quotes issue only scoped claims after unlock and preserve separate revision cookies", async (t) => {
  const api = await setup(t);
  const locked = await api.get();
  assert.equal(locked.status, 200);
  assert.equal(locked.headers.get("cache-control"), "private, no-store");
  assert.equal(locked.headers.getSetCookie().length, 0);
  assert.equal("services" in await locked.json(), false);
  assert.equal((await api.post("/verify-code", { code: "wrong" })).status, 401);
  assert.equal((await api.post("/view", {})).status, 204);
  assert.equal(api.getPrepareCount(), 0);

  const unlocked = await api.post("/verify-code", { code: "demo-only" });
  const payload = await unlocked.json();
  assert.equal("analyticsRowVersion" in payload, false);
  const first = payload.analytics as EstimateAnalyticsDescriptor;
  assert.ok(first.copy.en.about);
  assert.equal(first.branding.companyName, fakeBranding.companyName);
  const firstCookie = cookie(unlocked, "estimate_grant_");
  assert.match(firstCookie.header, /Path=\/api\/estimates\/slug\/demo-quote\/analytics/);
  assert.match(firstCookie.header, /HttpOnly/);
  assert.match(firstCookie.header, /Secure/);
  assert.match(firstCookie.header, /SameSite=Strict/);
  const legacyCookie = cookie(unlocked, "estimate_legacy_unlock=");
  assert.match(legacyCookie.header, /Path=\/api\/estimates\/slug\/demo-quote\/view/);
  const input = fakeSessionInput(first.revisionId);
  assert.equal((await api.post("/analytics/session", input)).status, 204);
  assert.equal((await api.post("/analytics/session", input, { Cookie: firstCookie.pair, Origin: "https://other.test" })).status, 204);
  assert.equal((await api.post("/analytics/session", input, { Cookie: firstCookie.pair, "x-test-admin": "1" })).status, 204);
  assert.equal((await api.post("/analytics/session", input, { Cookie: firstCookie.pair, "User-Agent": "Slackbot" })).status, 204);
  assert.equal((await api.post("/analytics/session?preview", input, { Cookie: firstCookie.pair })).status, 204);
  const started = await api.post("/analytics/session", input, { Cookie: firstCookie.pair });
  assert.equal(started.status, 200);
  const session = await started.json();
  const batch = { schemaVersion: 1, sessionId: session.sessionId, revisionId: input.revisionId, events: [fakeEvent("open", 2_000, {})] };
  assert.equal((await api.post("/analytics/events", batch, { Cookie: firstCookie.pair })).status, 200);
  assert.equal(api.recorded.length, 1);
  assert.equal(api.legacy.length, 0);

  api.setEstimate({ services: [fakeService({ price: "$900" })] });
  const newer = await api.post("/verify-code", { code: "demo-only" });
  const current = (await newer.json()).analytics as EstimateAnalyticsDescriptor;
  const currentCookie = cookie(newer, "estimate_grant_");
  assert.notEqual(first.revisionId, current.revisionId);
  assert.notEqual(firstCookie.pair.split("=")[0], currentCookie.pair.split("=")[0]);
  assert.equal((await api.post("/analytics/session", input, { Cookie: `${firstCookie.pair}; ${currentCookie.pair}` })).status, 200);

  // Gate rotation invalidates both the new and an admitted older revision.
  api.rotateGate("temporary-test-code");
  assert.equal((await api.post("/analytics/events", batch, { Cookie: firstCookie.pair })).status, 204);
  api.env.ESTIMATE_ANALYTICS_ENABLED = "false";
  api.rotateGate("demo-only");
  api.env.ESTIMATE_ANALYTICS_ENABLED = "true";
  assert.equal((await api.post("/analytics/session", input, { Cookie: firstCookie.pair })).status, 204);
  assert.equal((await api.post("/view", {}, { Cookie: legacyCookie.pair })).status, 204);
});

test("published deck unlocks freeze the rendered slide order and retain prior revision claims", async (t) => {
  const api = await setup(t);
  const deck = fakePublishedDeck();
  api.setPublishedDeck(deck);
  const locked = await api.get();
  assert.equal("deck" in await locked.json(), false);
  assert.equal(api.getDeckReads(), 0);
  assert.equal((await api.post("/verify-code", { code: "wrong" })).status, 401);
  assert.equal(api.getDeckReads(), 0);

  const unlocked = await api.post("/verify-code", { code: "demo-only" });
  const payload = await unlocked.json() as { renderer: string; deck: Deck; analytics: EstimateAnalyticsDescriptor; services: unknown[] };
  const { analytics: before } = payload;
  assert.equal(payload.renderer, "slides");
  assert.equal(before.rendererVersion, ESTIMATE_ANALYTICS_DECK_RENDERER_VERSION);
  assert.equal(payload.deck.slides.length, before.slides.length);
  assert.equal(before.slides[1].titlePt, "Criar um site novo");
  const frozen = await api.getRevision(before.revisionId);
  assert.deepEqual(frozen?.snapshot.estimate.deck, payload.deck);
  assert.deepEqual(payload.services, []);
  assert.deepEqual(frozen?.snapshot.estimate.services, []);
  assert.ok(!JSON.stringify(payload).includes("Sample website"));
  assert.ok(!JSON.stringify(payload.deck).includes("Private slide note"));
  assert.ok(!JSON.stringify(payload.deck).includes("Hidden draft wording"));
  const originalCookie = cookie(unlocked, "estimate_grant_").pair;

  const saved = fakePublishedDeck();
  saved.slides[2].title = { en: "Build the updated option", pt: "Desenvolver a opção atualizada" };
  api.setPublishedDeck(saved);
  const updated = await api.post("/verify-code", { code: "demo-only" });
  const { analytics: after } = await updated.json() as { analytics: EstimateAnalyticsDescriptor };
  assert.notEqual(after.revisionId, before.revisionId);
  assert.equal(after.slides[1].key, before.slides[1].key);
  const started = await api.post("/analytics/session", fakeSessionInput(before.revisionId), { Cookie: originalCookie });
  assert.equal(started.status, 200);
  const { sessionId } = await started.json() as { sessionId: string };
  const event = fakeEvent("slide_enter", 2_500, {}, before.slides[1].key);
  const batch = { schemaVersion: 1, sessionId, revisionId: before.revisionId, events: [event] };
  assert.equal((await api.post("/analytics/events", batch, { Cookie: originalCookie })).status, 200);
  assert.equal(api.recorded[0].events[0].slideKey, before.slides[1].key);
  api.rotateGate("replacement");
  assert.equal((await api.post("/analytics/events", batch, { Cookie: originalCookie })).status, 204);
});

test("preview never issues proof or records a legacy view, even on deck lookup fallback", async (t) => {
  const api = await setup(t);
  api.setPublishedDeck(fakePublishedDeck());
  const unlock = await api.post("/verify-code?slides=1", { code: "demo-only" });
  const preview = await unlock.json();
  assert.equal(preview.renderer, "slides");
  assert.equal("analytics" in preview, false);
  assert.deepEqual(unlock.headers.getSetCookie(), []);
  api.setPublishedDeck();
  const fallback = await api.post("/verify-code?slides=1", { code: "demo-only" });
  const nativePreview = await fallback.json();
  assert.equal("deck" in nativePreview, false);
  assert.equal("analytics" in nativePreview, false);
  assert.deepEqual(fallback.headers.getSetCookie(), []);
  api.setEstimate({ accessCode: null });
  assert.equal("analytics" in await (await api.get("?slides=1")).json(), false);
  assert.equal((await api.post("/view?slides=1", {})).status, 204);
  assert.equal((await api.post("/view?preview", {})).status, 204);
  assert.equal(api.getPrepareCount(), 0);
  assert.deepEqual(api.legacy, []);

  api.setPublishedDeck(fakePublishedDeck());
  const publicGet = await api.get();
  const publicVerify = await api.post("/verify-code", {});
  const direct = await publicGet.json();
  assert.deepEqual(await publicVerify.json(), { success: true, ...direct });
  assert.equal(direct.analytics.rendererVersion, ESTIMATE_ANALYTICS_DECK_RENDERER_VERSION);
});

test("a previously published all-hidden deck falls back to visible native content and matching analytics", async (t) => {
  const api = await setup(t);
  api.setEstimate({ accessCode: null });
  const deck = fakePublishedDeck();
  api.setPublishedDeck({ ...deck, slides: deck.slides.map((slide) => ({ ...slide, hidden: true })) });
  const response = await api.get();
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal("deck" in payload, false);
  assert.equal("renderer" in payload, false);
  assert.equal(payload.services[0].title, "Sample website");
  assert.equal(payload.analytics.rendererVersion, ESTIMATE_ANALYTICS_RENDERER_VERSION);
  assert.deepEqual(payload.analytics.slides.map((slide: { kind: string }) => slide.kind), ["cover", "about", "service", "closing"]);
});

test("a gate cycle during branding cannot turn an old unlock into a fresh grant", async (t) => {
  const api = await setup(t);
  const first = await api.post("/verify-code", { code: "demo-only" });
  const { analytics: before } = await first.json() as { analytics: EstimateAnalyticsDescriptor };
  api.duringBranding(() => {
    api.rotateGate("temporary-test-code");
    api.rotateGate("demo-only");
  });
  const stale = await api.post("/verify-code", { code: "demo-only" });
  assert.equal(stale.status, 200);
  assert.equal("analytics" in await stale.json(), false);
  assert.equal(stale.headers.getSetCookie().some((header) => header.startsWith("estimate_grant_")), false);
  const staleLegacy = cookie(stale, "estimate_legacy_unlock=");
  assert.equal((await api.post("/view", {}, { Cookie: staleLegacy.pair })).status, 204);
  assert.equal((await api.post("/analytics/session", fakeSessionInput(before.revisionId), {
    Cookie: cookie(first, "estimate_grant_").pair,
  })).status, 204);
  api.duringBranding();
  const fresh = await api.post("/verify-code", { code: "demo-only" });
  assert.equal((await fresh.json()).analytics.revisionId, before.revisionId);
  assert.equal((await api.post("/analytics/session", fakeSessionInput(before.revisionId), {
    Cookie: cookie(fresh, "estimate_grant_").pair,
  })).status, 200);
});

test("a stalled admin lookup cannot hold up a successful unlock or set late proof cookies", { timeout: 5_000 }, async (t) => {
  const api = await setup(t);
  let finishLookup!: (admin: boolean) => void;
  api.setAdminLookup(() => new Promise((resolve) => { finishLookup = resolve; }));
  const unlocked = await api.post("/verify-code", { code: "demo-only" }, { "x-test-admin": "1" });
  assert.equal(unlocked.status, 200);
  assert.equal("analytics" in await unlocked.json(), false);
  assert.equal(unlocked.headers.getSetCookie().length, 0);
  finishLookup(false);
  assert.equal(api.getPrepareCount(), 0);
});

test("case aliases use the same UUIDs for session authorization and event deduplication", async (t) => {
  const api = await setup(t);
  const unlocked = await api.post("/verify-code", { code: "demo-only" });
  const descriptor = (await unlocked.json()).analytics as EstimateAnalyticsDescriptor;
  const headers = { Cookie: cookie(unlocked, "estimate_grant_").pair };
  const input = fakeSessionInput(descriptor.revisionId.toUpperCase());
  const start = await api.post("/analytics/session", {
    ...input, clientSessionId: input.clientSessionId.toUpperCase(), browserId: input.browserId.toUpperCase(),
  }, headers);
  assert.equal(start.status, 200);
  const { sessionId } = await start.json() as { sessionId: string };
  const event = fakeEvent("slide_enter", 2_000, {}, descriptor.slides[2].key);
  const response = await api.post("/analytics/events", {
    schemaVersion: 1, sessionId: sessionId.toUpperCase(), revisionId: descriptor.revisionId.toUpperCase(),
    events: [event, { ...event, id: event.id.toUpperCase(), slideKey: "service:" + event.slideKey.slice(8).toUpperCase() }],
  }, headers);
  assert.equal(response.status, 200);
  assert.deepEqual(api.recorded[0], {
    schemaVersion: 1, sessionId, revisionId: descriptor.revisionId, events: [event, event],
  });
});

test("all analytics read routes require admin authentication before touching reports", async (t) => {
  const api = await setup(t);
  const rev = randomUUID();
  for (const suffix of ["", "/sessions", `/revisions/${rev}`, `/heatmap?revisionId=${rev}`]) {
    const response = await api.adminGet(suffix);
    assert.equal(response.status, 401);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
  }
});

test("flag-off, ineligible traffic and preparation failure leave the original quote usable", async (t) => {
  const api = await setup(t);
  api.setEstimate({ accessCode: null });
  api.env.ESTIMATE_ANALYTICS_ENABLED = "false";
  assert.equal((await api.get()).headers.getSetCookie().length, 0);
  assert.equal(api.getPrepareCount(), 0);
  assert.equal((await api.post("/view", {})).status, 200);
  assert.deepEqual(api.legacy, [{ id: 42, ip: undefined }]);

  api.env.ESTIMATE_ANALYTICS_ENABLED = "true";
  api.env.ESTIMATE_ANALYTICS_ESTIMATE_IDS = "43";
  const excluded = await api.get();
  assert.ok("services" in await excluded.json());
  assert.equal(api.getPrepareCount(), 0);
  api.env.ESTIMATE_ANALYTICS_ESTIMATE_IDS = "42";
  for (const response of [
    await api.get("?preview"), await api.get("", { "x-test-admin": "1" }), await api.get("", { "User-Agent": "Googlebot" }),
  ]) assert.equal("analytics" in await response.json(), false);
  assert.equal(api.getPrepareCount(), 0);
  assert.equal((await api.post("/view", {}, { "x-test-admin": "1" })).status, 204);
  assert.equal((await api.post("/view?preview", {})).status, 204);
  api.failPreparation();
  const fallback = await api.get();
  assert.equal(fallback.status, 200);
  const payload = await fallback.json();
  assert.equal("analytics" in payload, false);
  assert.ok("services" in payload);
  assert.equal(fallback.headers.getSetCookie().length, 0);
});

test("invalid payloads are nonretryable, large batches are bounded and stale proofs are no-ops", async (t) => {
  const api = await setup(t);
  api.setEstimate({ accessCode: null });
  const response = await api.get();
  const descriptor = (await response.json()).analytics as EstimateAnalyticsDescriptor;
  const { pair } = cookie(response, "estimate_grant_");
  const input = fakeSessionInput(descriptor.revisionId);
  assert.equal((await api.post("/analytics/session", { ...input, browserId: "invalid" }, { Cookie: pair })).status, 400);
  const session = await (await api.post("/analytics/session", input, { Cookie: pair })).json();
  const payload = { schemaVersion: 1, sessionId: session.sessionId, revisionId: input.revisionId, events: [fakeEvent("open", 2_000, {})] };
  assert.equal((await api.post("/analytics/events", { ...payload, private: "x".repeat(33_000) }, { Cookie: pair })).status, 413);
  assert.equal((await api.post("/analytics/events", { ...payload, events: [{ ...payload.events[0], text: "undesired" }] }, { Cookie: pair })).status, 400);
  api.failAppend();
  const transient = await api.post("/analytics/events", payload, { Cookie: pair });
  assert.equal(transient.status, 503);
  assert.equal(transient.headers.get("retry-after"), "5");
  api.setClock(new Date(descriptor.expiresAt));
  assert.equal((await api.post("/analytics/events", payload, { Cookie: pair })).status, 204);
});
