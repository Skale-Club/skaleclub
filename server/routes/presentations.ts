import { partialUpdateSchema } from "#shared/partial-update-schema.js";
import { routeParam } from "../lib/routeParam.js";
import type { Express } from "express";
import crypto from "crypto";
import { storage } from "../storage.js";
import { randomSlugSuffix } from "../lib/slug.js";
import { insertPresentationSchema } from "#shared/schema.js";
import { requireAdmin, sendError } from "./_shared.js";
import { rateLimitMiddleware } from "../lib/rateLimit.js";
import { z } from "zod";
import { publicDeckFields } from "../decks/documents.js";
import { presentationToDeck } from "#shared/slides/convert.js";

const thumbnailSchema = z.object({
  thumbnailUrl: z.string().startsWith("data:image/webp;base64,").max(1_000_000),
  thumbnailSignature: z.string().min(1).max(200),
});

function slugifyTitle(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "presentation";
}

async function buildUniquePresentationSlug(title: string): Promise<string> {
  const base = slugifyTitle(title);
  // Always append a short random suffix for newly created presentations so
  // slugs aren't trivially guessable from the title alone (same rule as
  // estimates). Existing stored slugs are unaffected.
  for (let i = 0; i < 5; i++) {
    const candidate = `${base}-${randomSlugSuffix()}`;
    if (!await storage.getPresentationBySlug(candidate)) return candidate;
  }
  return `${base}-${Date.now()}`;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
    .replace(/^-+|-+$/g, "") || "presentation";
}

export function registerPresentationsRoutes(app: Express) {
  // Literal-segment route registered FIRST — prevents Express matching "slug" as a :id UUID
  // (RESEARCH.md Pitfall 3 guard)
  app.get("/api/presentations/slug/:slug", async (req, res) => {
    try {
      const presentation = await storage.getPresentationBySlug(routeParam(req, "slug"));
      if (!presentation) return res.status(404).json({ message: "Presentation not found" });
      const { thumbnailUrl, thumbnailSignature, ...publicPresentation } = presentation as any;
      const deckFields = await publicDeckFields("presentation", presentation.id, req.query.slides === "1", () => presentationToDeck(presentation.slides ?? []));
      res.json({ ...publicPresentation, ...deckFields });
    } catch (err) {
      console.error("[presentations] GET /api/presentations/slug/:slug failed:", err);
      res.status(500).json({ message: "Failed to load presentation" });
    }
  });

  // PRES-17: Record view — called from client when viewing presentation
  // SHA-256 hash IP per ip_hash column intent (STATE.md Phase 15 decision)
  app.post("/api/presentations/:id/view", rateLimitMiddleware({ limit: 10, windowMs: 60_000 }), async (req, res) => {
    // Presentation ids are uuids — reject anything else before it reaches the
    // query layer (an invalid uuid literal is a Postgres error, not a 404).
    if (!UUID_RE.test(routeParam(req, "id"))) {
      return res.status(400).json({ message: "Invalid presentation id" });
    }
    try {
      // `req.ip`, not the raw header — see server/lib/turnstile.ts.
      const rawIp = (req.ip || "").toString();
      const ipHash = rawIp
        ? crypto.createHash("sha256").update(rawIp).digest("hex")
        : undefined;
      await storage.recordPresentationView(routeParam(req, "id"), ipHash);
      res.json({ success: true });
    } catch (err) {
      console.error("[presentations] POST /api/presentations/:id/view failed:", err);
      res.status(500).json({ message: "Failed to record view" });
    }
  });

  // PRES-05: Admin list — returns PresentationWithStats[] sorted by createdAt desc
  // listPresentations() already performs the LEFT JOIN + JSONB count query
  app.get("/api/presentations", requireAdmin, async (req, res) => {
    try {
      const limit = parseListParam(req.query.limit, 50, 1, 100);
      const offset = parseListParam(req.query.offset, 0, 0, Number.MAX_SAFE_INTEGER);
      const search = req.query.search as string | undefined;
      const result = await storage.listPresentations(limit, offset, search);
      res.json(result);
    } catch (err) {
      console.error("[presentations] GET /api/presentations failed:", err);
      res.status(500).json({ message: "Failed to load presentations" });
    }
  });

  // PRES-06: Create accepts { title, slug?, slides? }; slug is generated from title unless provided.
  app.post("/api/presentations", requireAdmin, async (req, res) => {
    try {
      const parsed = insertPresentationSchema.pick({ title: true, slug: true, slides: true }).safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: "Validation error", errors: parsed.error.issues });
      }
      const slug = parsed.data.slug
        ? normalizeCustomSlug(parsed.data.slug)
        : await buildUniquePresentationSlug(parsed.data.title);
      if (parsed.data.slug && await storage.getPresentationBySlug(slug)) {
        return res.status(409).json({ message: "Slug already in use" });
      }
      const presentation = await storage.createPresentation({ title: parsed.data.title, slides: parsed.data.slides ?? [], slug });
      res.status(201).json({ id: presentation.id, slug: presentation.slug, slides: presentation.slides });
    } catch (err) {
      sendError(res, err, "Failed to create presentation");
    }
  });

  // Upload a slide image to Supabase Storage; returns { url } for use in slide style.bgImageUrl.
  // Accepts { base64, filename, mimeType }. Large body limit set in LARGE_BODY_RE (server/app.ts).
  app.post("/api/presentations/upload-image", requireAdmin, async (req, res) => {
    try {
      const schema = z.object({
        base64: z.string().min(1),
        filename: z.string().min(1).max(200),
        mimeType: z.string().regex(/^image\//),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: "Validation error", errors: parsed.error.issues });
      }
      const { base64, filename, mimeType } = parsed.data;
      const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '');
      const path = `presentations/${crypto.randomUUID()}-${safeName}`;
      const buf = Buffer.from(base64, 'base64');
      const supabaseUrl = process.env.SUPABASE_URL;
      const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (!supabaseUrl || !serviceKey) {
        return res.status(500).json({ message: "Storage not configured" });
      }
      const uploadRes = await fetch(`${supabaseUrl}/storage/v1/object/uploads/${path}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${serviceKey}`,
          'Content-Type': mimeType,
          'x-upsert': 'true',
        },
        body: buf,
      });
      if (!uploadRes.ok) {
        const text = await uploadRes.text();
        console.error("[presentations] Storage upload failed:", uploadRes.status, text);
        return res.status(502).json({ message: "Storage upload failed" });
      }
      const url = `${supabaseUrl}/storage/v1/object/public/uploads/${path}`;
      res.json({ url });
    } catch (err) {
      console.error("[presentations] POST /api/presentations/upload-image failed:", err);
      res.status(500).json({ message: "Failed to upload image" });
    }
  });

  // PRES-07: Update — accepts title/slides; version NOT in insertPresentationSchema
  // so it must be injected manually as existing.version + 1 (RESEARCH.md Pitfall 2 guard)
  // IDs are UUID strings — do NOT call Number(routeParam(req, "id"))
  app.put("/api/presentations/:id", requireAdmin, async (req, res) => {
    try {
      const updateSchema = partialUpdateSchema(insertPresentationSchema);
      const parsed = updateSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: "Validation error", errors: parsed.error.issues });
      }
      const existing = await storage.getPresentation(routeParam(req, "id"));
      if (!existing) return res.status(404).json({ message: "Presentation not found" });
      const updateData = { ...parsed.data };
      if (typeof updateData.slug === "string") {
        const slug = normalizeCustomSlug(updateData.slug);
        const slugOwner = await storage.getPresentationBySlug(slug);
        if (slugOwner && slugOwner.id !== existing.id) {
          return res.status(409).json({ message: "Slug already in use" });
        }
        updateData.slug = slug;
      }
      const updated = await storage.updatePresentation(routeParam(req, "id"), {
        ...updateData,
        version: existing.version + 1,
      });
      res.json(updated);
    } catch (err) {
      sendError(res, err, "Failed to update presentation");
    }
  });

  app.put("/api/presentations/:id/thumbnail", requireAdmin, async (req, res) => {
    try {
      const parsed = thumbnailSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ message: "Validation error", errors: parsed.error.issues });
      }
      const existing = await storage.getPresentation(routeParam(req, "id"));
      if (!existing) return res.status(404).json({ message: "Presentation not found" });
      const updated = await storage.updatePresentation(routeParam(req, "id"), parsed.data);
      res.json(updated);
    } catch (err) {
      sendError(res, err, "Failed to update thumbnail");
    }
  });

  // PRES-08: Delete — 404-guard before delete; cascade of presentation_views is DB-handled
  app.delete("/api/presentations/:id", requireAdmin, async (req, res) => {
    try {
      const existing = await storage.getPresentation(routeParam(req, "id"));
      if (!existing) return res.status(404).json({ message: "Presentation not found" });
      await storage.deletePresentation(routeParam(req, "id"));
      res.json({ success: true });
    } catch (err) {
      sendError(res, err, "Failed to delete presentation");
    }
  });
}
