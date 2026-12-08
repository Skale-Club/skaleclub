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
import type { EstimateAnalyticsBatch, EstimateAnalyticsDescriptor } from "#shared/estimate-analytics.js";
import { fakeBranding, fakeEstimate, fakeEstimateDate, fakeEvent, fakeService, fakeSessionInput } from "./fixtures.js";

const visitorAgent = "Mozilla/5.0 Test Browser";

async function setup(t: TestContext) {
  let estimate = { ...fakeEstimate(), analyticsRowVersion: "1" };
  let clock = fakeEstimateDate;
  let prepareCount = 0;
  let failPreparation = false;
  let failAppend = false;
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
  registerEstimatesRoutes(app, access);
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
  const get = (suffix = "", headers?: Record<string, string>) =>
    fetch(quote + suffix, { headers: { "User-Agent": visitorAgent, ...headers } });
  const post = (suffix: string, body: unknown, headers?: Record<string, string>) =>
    fetch(quote + suffix, {
      method: "POST", headers: { "Content-Type": "application/json", "User-Agent": visitorAgent, Origin: origin, ...headers },
      body: JSON.stringify(body),
    });

  return {
    get, post, env, legacy, recorded, getPrepareCount: () => prepareCount,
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
