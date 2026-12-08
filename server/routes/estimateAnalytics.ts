import type { Express, Request, Response } from "express";
import { eq } from "drizzle-orm";
import { z } from "zod";
import {
  ESTIMATE_ANALYTICS_MAX_BATCH_BYTES, analyticsDeviceSchema, analyticsLanguageSchema, analyticsUuidSchema,
  estimateAnalyticsBatchSchema, estimateAnalyticsSessionSchema, estimateAnalyticsSlideKeySchema, isSupportedEstimateAnalyticsRenderer,
} from "#shared/estimate-analytics.js";
import { companySettings, users } from "#shared/schema.js";
import { db, pool } from "../db.js";
import { storage } from "../storage.js";
import { rateLimit, normalizeIpKey } from "../lib/rateLimit.js";
import { routeParam } from "../lib/routeParam.js";
import { analyticsBranding } from "../estimateAnalytics/identity.js";
import { createEstimateAnalyticsAccess } from "../estimateAnalytics/access.js";
import { PostgresEstimateAnalyticsStore } from "../estimateAnalytics/postgresStore.js";
import { PostgresEstimateAnalyticsReports, analyticsDateRange } from "../estimateAnalytics/reports.js";
import { analyticsEnabledForEstimate } from "../estimateAnalytics/proof.js";
import type { EstimateAnalyticsStore } from "../estimateAnalytics/store.js";
import { requireAdmin } from "./_shared.js";

const store = new PostgresEstimateAnalyticsStore(pool);
const reports = new PostgresEstimateAnalyticsReports(pool);
const isAdmin = async (userId: string): Promise<boolean> => {
  const [row] = await db.select({ isAdmin: users.isAdmin }).from(users).where(eq(users.id, userId));
  return row?.isAdmin === true;
};
const findEstimate = (slug: string) => storage.getEstimateBySlug(slug);
export const estimateAnalyticsAccess = createEstimateAnalyticsAccess({
  store, findEstimate, isAdmin,
  branding: async () => {
    const [branding] = await db.select({
      companyName: companySettings.companyName, logoAvatarFull: companySettings.logoAvatarFull,
      logoDark: companySettings.logoDark, logoMain: companySettings.logoMain,
      logoAvatarMark: companySettings.logoAvatarMark, logoIcon: companySettings.logoIcon,
    }).from(companySettings).orderBy(companySettings.id).limit(1);
    return analyticsBranding(branding);
  },
});

const querySchema = z.object({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  revisionId: analyticsUuidSchema.optional(),
  language: analyticsLanguageSchema.optional(),
  device: analyticsDeviceSchema.optional(),
  viewportWidth: z.coerce.number().int().min(1).max(8192).optional(),
  viewportHeight: z.coerce.number().int().min(1).max(8192).optional(),
  slideKey: estimateAnalyticsSlideKeySchema.optional(),
});
const timelineQuerySchema = querySchema.extend({
  cursor: z.string().max(180).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

function noStore(res: Response) {
  res.set("Cache-Control", "private, no-store");
}

function oversized(req: Request): boolean {
  const raw = req.rawBody;
  return (Buffer.isBuffer(raw) ? raw.length : Buffer.byteLength(JSON.stringify(req.body ?? null))) >
    ESTIMATE_ANALYTICS_MAX_BATCH_BYTES;
}

function transient(res: Response) {
  return res.set("Retry-After", "5").status(503).json({ message: "Analytics temporarily unavailable" });
}

type WriteDependencies = {
  store: EstimateAnalyticsStore;
  access: ReturnType<typeof createEstimateAnalyticsAccess>;
  now?: () => Date;
  env?: () => NodeJS.ProcessEnv;
  throttle?: (req: Request, kind: "session" | "events") => boolean;
};

export function registerEstimateAnalyticsWrites(app: Express, deps: WriteDependencies) {
  const now = deps.now ?? (() => new Date());
  const env = deps.env ?? (() => process.env);
  const throttle = deps.throttle ?? ((req: Request, kind: "session" | "events") =>
    rateLimit(`estimate-analytics:${kind}:${normalizeIpKey(req.ip ?? "")}`, { limit: 180, windowMs: 60_000 }));
  const path = "/api/estimates/slug/:slug/analytics";
  app.post(`${path}/session`, async (req, res) => {
    noStore(res);
    if (env().ESTIMATE_ANALYTICS_ENABLED !== "true") return res.sendStatus(204);
    if (oversized(req)) return res.sendStatus(413);
    const parsed = estimateAnalyticsSessionSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid analytics session" });
    try {
      const grant = await deps.access.authenticate(req, routeParam(req, "slug"), parsed.data.revisionId);
      if (!grant) return res.sendStatus(204);
      if (throttle(req, "session")) return res.set("Retry-After", "10").sendStatus(429);
      const session = await deps.store.admitSession(grant, parsed.data, now());
      return session ? res.json(session) : res.sendStatus(204);
    } catch {
      return transient(res);
    }
  });
  app.post(`${path}/events`, async (req, res) => {
    noStore(res);
    if (env().ESTIMATE_ANALYTICS_ENABLED !== "true") return res.sendStatus(204);
    if (oversized(req)) return res.sendStatus(413);
    const parsed = estimateAnalyticsBatchSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: "Invalid analytics batch" });
    try {
      const grant = await deps.access.authenticate(req, routeParam(req, "slug"), parsed.data.revisionId);
      if (!grant) return res.sendStatus(204);
      if (throttle(req, "events")) return res.set("Retry-After", "10").sendStatus(429);
      const result = await deps.store.appendBatch(grant, parsed.data, now());
      return result ? res.json(result) : res.sendStatus(204);
    } catch {
      return transient(res);
    }
  });
}

function estimateIdFrom(req: Request): number | null {
  const value = routeParam(req, "id");
  const id = Number(value);
  return /^[1-9]\d*$/.test(value) && Number.isSafeInteger(id) && id <= 2_147_483_647 ? id : null;
}

export function registerEstimateAnalyticsReads(app: Express) {
  const path = "/api/estimates/:id/analytics";
  app.use(path, (_req, res, next) => { noStore(res); next(); });
  app.get(path, requireAdmin, async (req, res) => {
    const id = estimateIdFrom(req);
    const filters = querySchema.safeParse(req.query);
    if (!id || !filters.success) return res.status(400).json({ message: "Invalid analytics filters" });
    const range = analyticsDateRange(filters.data);
    if (!range) return res.status(400).json({ message: "Invalid analytics date range" });
    try {
      if (!await storage.getEstimate(id)) return res.sendStatus(404);
      return res.json(await reports.summary(id, range, filters.data, analyticsEnabledForEstimate(id)));
    } catch {
      return transient(res);
    }
  });
  app.get(`${path}/sessions`, requireAdmin, async (req, res) => {
    const id = estimateIdFrom(req);
    const filters = timelineQuerySchema.safeParse(req.query);
    if (!id || !filters.success) return res.status(400).json({ message: "Invalid analytics filters" });
    const range = analyticsDateRange(filters.data);
    if (!range) return res.status(400).json({ message: "Invalid analytics date range" });
    if (!analyticsEnabledForEstimate(id)) return res.json({ sessions: [], nextCursor: null });
    try {
      const timeline = await reports.sessions(id, range, filters.data, filters.data.cursor, filters.data.limit ?? 25);
      return timeline ? res.json(timeline) : res.status(400).json({ message: "Invalid analytics cursor" });
    } catch {
      return transient(res);
    }
  });
  app.get(`${path}/revisions/:revisionId`, requireAdmin, async (req, res) => {
    const id = estimateIdFrom(req);
    const revisionId = analyticsUuidSchema.safeParse(routeParam(req, "revisionId"));
    if (!id || !revisionId.success) return res.status(400).json({ message: "Invalid estimate revision" });
    if (!analyticsEnabledForEstimate(id)) return res.sendStatus(404);
    try {
      const row = await store.findRevision(id, revisionId.data);
      if (!row) return res.sendStatus(404);
      return res.json({
        revisionId: row.id, rendererVersion: row.rendererVersion, createdAt: row.createdAt.toISOString(),
        slides: row.slides, snapshot: row.snapshot,
      });
    } catch {
      return transient(res);
    }
  });
  app.get(`${path}/heatmap`, requireAdmin, async (req, res) => {
    const id = estimateIdFrom(req);
    const filters = querySchema.safeParse(req.query);
    if (!id || !filters.success || !filters.data.revisionId) return res.status(400).json({ message: "Select an estimate revision" });
    const range = analyticsDateRange(filters.data);
    if (!range) return res.status(400).json({ message: "Invalid analytics date range" });
    if (!analyticsEnabledForEstimate(id)) return res.sendStatus(404);
    try {
      const revision = await store.findRevision(id, filters.data.revisionId);
      if (!revision) return res.sendStatus(404);
      if (!isSupportedEstimateAnalyticsRenderer(revision.rendererVersion)) {
        return res.status(409).json({ message: "This revision cannot be rendered by the current heatmap" });
      }
      return res.json(await reports.heatmap(id, range, filters.data));
    } catch {
      return transient(res);
    }
  });

}

export function registerEstimateAnalyticsRoutes(app: Express) {
  registerEstimateAnalyticsWrites(app, { store, access: estimateAnalyticsAccess });
  registerEstimateAnalyticsReads(app);
  const collecting = (process.env.ESTIMATE_ANALYTICS_ESTIMATE_IDS ?? "").split(",")
    .some((value) => /^[1-9]\d*$/.test(value.trim()) && analyticsEnabledForEstimate(Number(value.trim())));
  if (collecting || process.env.ESTIMATE_ANALYTICS_RETENTION_ENABLED === "true") {
    const prune = () => { void store.prune(new Date()).catch(() => console.warn("[estimate-analytics] retention sweep failed")); };
    prune();
    setInterval(prune, 15 * 60_000).unref();
  }
}
