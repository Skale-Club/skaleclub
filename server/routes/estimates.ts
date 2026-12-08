import { partialUpdateSchema } from "#shared/partial-update-schema.js";
import { routeParam } from "../lib/routeParam.js";
import type { Express, Request, Response } from "express";
import crypto from "crypto";
import { storage } from "../storage.js";
import { insertEstimateSchema, type Estimate } from "#shared/schema.js";
import { requireAdmin, sendError } from "./_shared.js";
import { rateLimit, rateLimitMiddleware, normalizeIpKey } from "../lib/rateLimit.js";
import { randomSlugSuffix } from "../lib/slug.js";
import { z } from "zod";
import { estimateAnalyticsAccess } from "./estimateAnalytics.js";
import { createServiceTrackingIds, InvalidServiceTrackingIdError, publicEstimateDeck, reconcileServiceTrackingIds, servicesWithTrackingIds } from "../estimateAnalytics/identity.js";
import { publicDeckFields } from "../decks/documents.js";
import { estimateToDeck } from "#shared/slides/convert.js";
import { getEstimatePreviewRow, renderEstimatePreviewPng } from "../seo/estimatePreview.js";

const thumbnailSchema = z.object({
  thumbnailUrl: z.string().startsWith("data:image/webp;base64,").max(1_000_000),
  thumbnailSignature: z.string().min(1).max(200),
});

function slugifyName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "estimate";
}

async function buildUniqueEstimateSlug(data: {
  companyName?: string | null;
  contactName?: string | null;
  clientName: string;
}): Promise<string> {
  const source = data.companyName?.trim() || data.contactName?.trim() || data.clientName.trim();
  const base = slugifyName(source);

  // Always append a short random suffix for newly created estimates so slugs
  // aren't trivially guessable from the company/contact name alone (SEC-01
  // defense-in-depth). Existing stored slugs are unaffected — this only
  // changes what's generated going forward.
  for (let i = 0; i < 5; i++) {
    const candidate = `${base}-${randomSlugSuffix()}`;
    if (!await storage.getEstimateBySlug(candidate)) return candidate;
  }

  return `${base}-${Date.now()}`;
}

// Estimate ids are `serial` — reject anything that isn't a positive integer
// before it reaches the query layer as NaN.
// Admin list pagination: a missing or non-numeric value falls back to the
// default rather than reaching SQL as NaN; the cap bounds a single page.
function parseListParam(raw: unknown, fallback: number, min: number, max: number): number {
  const value = Number(raw);
  if (!Number.isInteger(value)) return fallback;
  return Math.min(Math.max(value, min), max);
}

function normalizeCustomSlug(slug: string): string {
  return slug
    .toLowerCase()
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "estimate";
}

// Strips access_code + thumbnail fields from an estimate for client consumption
// (D-07, RESEARCH pitfall 1). Used for both the public (no-gate) slug response
// and the post-unlock verify-code response - same shape either way.
function toPublicEstimate(estimate: Estimate & { analyticsRowVersion?: string }) {
  const { accessCode, thumbnailUrl, thumbnailSignature, analyticsRowVersion, ...publicEstimate } = estimate;
  return { ...publicEstimate, hasAccessCode: Boolean(accessCode) };
}

// `req.ip` only. Reading the leftmost X-Forwarded-For entry let a caller pick
// their own rate-limit key, which mattered most right here: the access-code
// check below allows 10 guesses per 5 minutes, and a spoofable key turned that
// into an unlimited brute force against a plaintext code that unlocks a full
// estimate with pricing.
function getRequestIp(req: { headers: Record<string, unknown>; ip?: string }): string {
  return req.ip || "unknown";
}

// Constant-time access-code comparison - guards against timing attacks that
// could leak code length/contents. Mismatched lengths are treated as failure
// without ever calling timingSafeEqual (which throws on differing lengths).
function isValidAccessCode(stored: string, provided: string): boolean {
  const storedBuf = Buffer.from(stored);
  const providedBuf = Buffer.from(provided);
  if (storedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(storedBuf, providedBuf);
}

// Per-IP rate limit for verify-code guesses (SEC-01): 10 per 5 minutes.
function isVerifyCodeRateLimited(ip: string): boolean {
  return rateLimit(`verify:${normalizeIpKey(ip)}`, { limit: 10, windowMs: 5 * 60_000 });
}

export function registerEstimatesRoutes(app: Express, analyticsAccess = estimateAnalyticsAccess, loadPublicDeck = publicDeckFields) {
  async function preparePublicEstimate(req: Request, res: Response, estimate: Estimate & { analyticsRowVersion?: string }, gateVerified = false) {
    const { deck } = await loadPublicDeck("estimate", String(estimate.id), req.query.slides === "1", () => estimateToDeck({
      clientName: estimate.clientName,
      companyName: estimate.companyName,
      contactName: estimate.contactName,
      services: estimate.services ?? [],
    }));
    const visibleDeck = deck && publicEstimateDeck(deck);
    const publicDeck = visibleDeck?.slides.length ? visibleDeck : undefined;
    const analytics = await analyticsAccess.prepare(req, res, estimate, gateVerified, publicDeck);
    return {
      ...toPublicEstimate(estimate),
      ...(publicDeck ? { deck: publicDeck, renderer: "slides" as const, services: [] } : {}),
      ...(analytics ? { analytics } : {}),
    };
  }

  // Public slug endpoint registered first to avoid Express matching "slug" as an :id value
  app.get("/api/estimates/slug/:slug", async (req, res) => {
    try {
      res.set("Cache-Control", "private, no-store");
      const estimate = await storage.getEstimateBySlug(routeParam(req, "slug"), true);
      if (!estimate) return res.status(404).json({ message: "Estimate not found" });
      // Gated estimates: enforce the access-code wall server-side (SEC-01). Only
      // minimal, non-confidential metadata needed to render the gate is returned -
      // no services, pricing, notes, or other financial/line-item data.
      if (estimate.accessCode) {
        return res.json({
          slug: estimate.slug,
          clientName: estimate.clientName,
          companyName: estimate.companyName,
          contactName: estimate.contactName,
          hasAccessCode: true,
        });
      }
      // No gate set - full public estimate, minus access_code/thumbnail fields.
      res.json(await preparePublicEstimate(req, res, estimate));
    } catch (err) {
      console.error("[estimates] GET /api/estimates/slug/:slug failed:", err);
      res.status(500).json({ message: "Failed to load estimate" });
    }
  });

  // Link-preview image for /e/<slug> (og:image). An unknown or gated slug gets
  // the neutral Skale Club card, so the response never tells whether a slug
  // exists or whom a gated proposal is for. The URL carries ?v=<name hash>, so
  // a renamed proposal gets a new URL and the image itself can be cached.
  app.get("/api/estimates/slug/:slug/preview.png", rateLimitMiddleware({ limit: 60, windowMs: 60_000 }), async (req, res) => {
    try {
      const [row, settings] = await Promise.all([
        getEstimatePreviewRow(routeParam(req, "slug")),
        storage.getCompanySettings().catch(() => null),
      ]);
      const png = renderEstimatePreviewPng(row, settings?.companyName?.trim() || "Skale Club");
      res.set("Content-Type", "image/png");
      res.set("Cache-Control", "public, max-age=3600, s-maxage=86400");
      res.set("X-Robots-Tag", "noindex");
      res.send(png);
    } catch (err) {
      console.error("[estimates] GET /api/estimates/slug/:slug/preview.png failed:", err);
      res.status(500).json({ message: "Failed to render preview" });
    }
  });

  app.post("/api/estimates/slug/:slug/view", rateLimitMiddleware({ limit: 10, windowMs: 60_000 }), async (req, res) => {
    try {
      res.set("Cache-Control", "private, no-store");
      const estimate = await storage.getEstimateBySlug(routeParam(req, "slug"), true);
      if (!estimate || !await analyticsAccess.allowLegacy(req, estimate)) return res.sendStatus(204);
      // This compatibility route records unqualified opens only. Never add a
      // corresponding row for an event from the detailed analytics endpoint.
      await storage.recordEstimateView(estimate.id);
      res.json({ success: true });
    } catch (err) {
      console.error("[estimates] POST /api/estimates/slug/:slug/view failed:", err);
      res.status(500).json({ message: "Failed to record view" });
    }
  });

  app.post("/api/estimates/slug/:slug/verify-code", async (req, res) => {
    try {
      res.set("Cache-Control", "private, no-store");
      const ip = getRequestIp(req);
      if (isVerifyCodeRateLimited(ip)) {
        return res.status(429).json({ message: "Too many attempts. Please try again later." });
      }
      const { code } = req.body as { code?: unknown };
      const estimate = await storage.getEstimateBySlug(routeParam(req, "slug"), true);
      if (!estimate) return res.status(404).json({ message: "Estimate not found" });
      // Constant-time comparison (NOT bcrypt: codes must be readable for GHL automation)
      const provided = typeof code === "string" ? code : "";
      if (estimate.accessCode && !isValidAccessCode(estimate.accessCode, provided)) {
        return res.status(401).json({ message: "Incorrect code" });
      }
      res.json({ success: true, ...(await preparePublicEstimate(req, res, estimate, true)) });
    } catch (err) {
      console.error("[estimates] POST /api/estimates/slug/:slug/verify-code failed:", err);
      res.status(500).json({ message: "Failed to verify access code" });
    }
  });

  app.get("/api/estimates", requireAdmin, async (req, res) => {
    try {
      const limit = parseListParam(req.query.limit, 50, 1, 100);
      const offset = parseListParam(req.query.offset, 0, 0, Number.MAX_SAFE_INTEGER);
      const search = req.query.search as string | undefined;
      const result = await storage.listEstimates(limit, offset, search);
      res.json({ ...result, data: result.data.map((estimate) => ({
        ...estimate, services: servicesWithTrackingIds(estimate.id, estimate.services),
      })) });
    } catch (err) {
      console.error("[estimates] GET /api/estimates failed:", err);
      res.status(500).json({ message: "Failed to load estimates" });
    }
  });

  app.post("/api/estimates", requireAdmin, async (req, res) => {
    try {
      const bodySchema = insertEstimateSchema.omit({ slug: true });
      const parsed = bodySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: "Validation error", errors: parsed.error.issues });
      }
      const slug = await buildUniqueEstimateSlug(parsed.data);
      const estimate = await storage.createEstimate({ ...parsed.data, slug, services: createServiceTrackingIds(parsed.data.services) });
      res.status(201).json(estimate);
    } catch (err) {
      sendError(res, err, "Failed to create estimate");
    }
  });

  app.put("/api/estimates/:id", requireAdmin, async (req, res) => {
    try {
      const updateSchema = partialUpdateSchema(insertEstimateSchema);
      const parsed = updateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: "Validation error", errors: parsed.error.issues });
      }
      const existing = await storage.getEstimate(Number(routeParam(req, "id")));
      if (!existing) return res.status(404).json({ message: "Estimate not found" });
      const updateData = { ...parsed.data };
      if (updateData.services) {
        updateData.services = reconcileServiceTrackingIds(servicesWithTrackingIds(existing.id, existing.services), updateData.services);
      }
      if (typeof updateData.slug === "string") {
        const slug = normalizeCustomSlug(updateData.slug);
        const slugOwner = await storage.getEstimateBySlug(slug);
        if (slugOwner && slugOwner.id !== existing.id) {
          return res.status(409).json({ message: "Slug already in use" });
        }
        updateData.slug = slug;
      }
      const estimate = await storage.updateEstimate(Number(routeParam(req, "id")), updateData);
      res.json(estimate);
    } catch (err) {
      if (err instanceof InvalidServiceTrackingIdError) return res.status(400).json({ message: err.message });
      sendError(res, err, "Failed to update estimate");
    }
  });

  app.put("/api/estimates/:id/thumbnail", requireAdmin, async (req, res) => {
    try {
      const parsed = thumbnailSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: "Validation error", errors: parsed.error.issues });
      }
      const existing = await storage.getEstimate(Number(routeParam(req, "id")));
      if (!existing) return res.status(404).json({ message: "Estimate not found" });
      const estimate = await storage.updateEstimate(Number(routeParam(req, "id")), parsed.data);
      res.json(estimate);
    } catch (err) {
      sendError(res, err, "Failed to update thumbnail");
    }
  });

  app.delete("/api/estimates/:id", requireAdmin, async (req, res) => {
    try {
      await storage.deleteEstimate(Number(routeParam(req, "id")));
      res.json({ success: true });
    } catch (err) {
      sendError(res, err, "Failed to delete estimate");
    }
  });
}
