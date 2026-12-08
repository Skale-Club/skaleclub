import type { Express, Request, Response } from "express";
import { z } from "zod";
import { requireAdmin } from "./_shared.js";
import {
  DeckConflictError,
  DeckNotFoundError,
  EmptyPublishedDeckError,
  getDeck,
  getDeckRevision,
  listDeckRevisions,
  restoreDeckRevision,
  setDeckRenderer,
} from "../decks/store.js";
import {
  DeckDocumentError,
  currentDeck,
  previewPath,
  resolveDocument,
  saveDeckGuarded,
  type ResolvedDocument,
} from "../decks/documents.js";
import { validateDeck } from "#shared/slides/validate.js";
import { DECK_DOCUMENT_TYPES, DECK_RENDERERS } from "#shared/schema/decks.js";

/**
 * Admin API for the shared slide editor. Saves carry the revision the editor
 * loaded; a stale one answers 409 with the current revision so the editor can
 * reload instead of overwriting an MCP or another tab's change.
 */

const typeParam = z.enum(DECK_DOCUMENT_TYPES);

async function documentFrom(req: Request): Promise<ResolvedDocument> {
  const type = typeParam.safeParse(req.params.type);
  if (!type.success) throw new DeckDocumentError("Unknown document type", 404);
  return resolveDocument(type.data, String(req.params.id));
}

function actorOf(req: Request): string | null {
  const sess = req.session as unknown as { userId?: string | number } | undefined;
  return sess?.userId != null ? `admin:${sess.userId}` : "admin";
}

function fail(res: Response, err: unknown) {
  if (err instanceof DeckConflictError) {
    return res.status(409).json({ message: "The deck changed since you opened it", currentRevision: err.currentRevision });
  }
  if (err instanceof DeckNotFoundError) return res.status(404).json({ message: err.message });
  if (err instanceof EmptyPublishedDeckError) return res.status(422).json({ message: err.message });
  if (err instanceof DeckDocumentError) return res.status(err.status).json({ message: err.message });
  if (err instanceof z.ZodError) return res.status(400).json({ message: "Invalid request", errors: err.issues });
  console.error("[decks] request failed:", err);
  return res.status(500).json({ message: "Deck request failed" });
}

const saveBody = z.object({
  deck: z.unknown(),
  baseRevision: z.number().int().min(0),
  summary: z.string().max(200).optional(),
});

export function registerDeckRoutes(app: Express) {
  app.get("/api/decks/:type/:id", requireAdmin, async (req, res) => {
    try {
      const doc = await documentFrom(req);
      const current = await currentDeck(doc);
      res.json({
        documentType: doc.documentType,
        documentId: doc.documentId,
        title: doc.title,
        slug: doc.slug,
        previewPath: previewPath(doc),
        ...current,
        validation: validateDeck(current.deck),
      });
    } catch (err) {
      fail(res, err);
    }
  });

  app.post("/api/decks/validate", requireAdmin, (req, res) => {
    res.json(validateDeck(req.body?.deck));
  });

  app.put("/api/decks/:type/:id", requireAdmin, async (req, res) => {
    try {
      const doc = await documentFrom(req);
      const body = saveBody.parse(req.body);
      const current = await currentDeck(doc);
      if (body.baseRevision !== current.revision) throw new DeckConflictError(current.revision);
      const result = await saveDeckGuarded({
        doc,
        current,
        deck: body.deck,
        baseRevision: body.baseRevision,
        source: "admin",
        actor: actorOf(req),
        summary: body.summary ?? null,
      });
      if (!result.saved) {
        return res.status(422).json({ message: "The deck has new validation errors", issues: result.issues, validation: result.validation });
      }
      res.json({ revision: result.stored.revision, renderer: result.stored.renderer, deck: result.stored.deck, validation: result.validation });
    } catch (err) {
      fail(res, err);
    }
  });

  app.get("/api/decks/:type/:id/revisions", requireAdmin, async (req, res) => {
    try {
      const doc = await documentFrom(req);
      res.json(await listDeckRevisions(doc.documentType, doc.documentId, 100));
    } catch (err) {
      fail(res, err);
    }
  });

  app.get("/api/decks/:type/:id/revisions/:revision", requireAdmin, async (req, res) => {
    try {
      const doc = await documentFrom(req);
      const revision = z.coerce.number().int().min(1).parse(req.params.revision);
      res.json({ revision, deck: await getDeckRevision(doc.documentType, doc.documentId, revision) });
    } catch (err) {
      fail(res, err);
    }
  });

  app.post("/api/decks/:type/:id/restore", requireAdmin, async (req, res) => {
    try {
      const doc = await documentFrom(req);
      const body = z.object({ revision: z.number().int().min(1), baseRevision: z.number().int().min(1) }).parse(req.body);
      const restored = await restoreDeckRevision({ documentType: doc.documentType, documentId: doc.documentId, ...body, actor: actorOf(req) });
      res.json({ revision: restored.revision, renderer: restored.renderer, deck: restored.deck, validation: validateDeck(restored.deck) });
    } catch (err) {
      fail(res, err);
    }
  });

  app.put("/api/decks/:type/:id/renderer", requireAdmin, async (req, res) => {
    try {
      const doc = await documentFrom(req);
      const { renderer } = z.object({ renderer: z.enum(DECK_RENDERERS) }).parse(req.body);
      const stored = await getDeck(doc.documentType, doc.documentId);
      if (!stored) throw new DeckNotFoundError(doc.documentType, doc.documentId);
      if (renderer === "slides") {
        const validation = validateDeck(stored.deck);
        if (!validation.ok) return res.status(422).json({ message: "Fix the validation errors first", validation });
      }
      const switched = await setDeckRenderer(doc.documentType, doc.documentId, renderer);
      res.json({ renderer: switched.renderer, revision: switched.revision });
    } catch (err) {
      fail(res, err);
    }
  });
}
