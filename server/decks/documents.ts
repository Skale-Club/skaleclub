import { storage } from "../storage.js";
import { getDeck, saveDeck, type StoredDeck } from "./store.js";
import { estimateToDeck, presentationToDeck } from "#shared/slides/convert.js";
import { hasVisibleDeckSlides, type Deck } from "#shared/slides/schema.js";
import { validateDeck, type DeckIssue, type DeckValidation } from "#shared/slides/validate.js";
import type { DeckDocumentType, DeckRenderer, DeckRevisionSource } from "#shared/schema/decks.js";

/**
 * Document lookup shared by the MCP deck tools and the admin deck routes: finds
 * the estimate or presentation, and serves its stored deck or, before the first
 * save, its legacy content converted on the fly (revision 0).
 */

export class DeckDocumentError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
    this.name = "DeckDocumentError";
  }
}

export interface ResolvedDocument {
  documentType: DeckDocumentType;
  documentId: string;
  slug: string;
  title: string;
  legacyDeck: () => Deck;
}

export async function resolveDocument(documentType: DeckDocumentType, id?: string, slug?: string): Promise<ResolvedDocument> {
  if (!id && !slug) throw new DeckDocumentError("Provide id or slug");
  if (documentType === "estimate") {
    const numericId = id ? Number(id) : NaN;
    if (id && (!Number.isInteger(numericId) || numericId <= 0)) throw new DeckDocumentError("Estimate id must be a positive integer");
    const estimate = id ? await storage.getEstimate(numericId) : await storage.getEstimateBySlug(slug!);
    if (!estimate) throw new DeckDocumentError("Estimate not found", 404);
    return {
      documentType,
      documentId: String(estimate.id),
      slug: estimate.slug,
      title: estimate.companyName || estimate.clientName,
      legacyDeck: () => estimateToDeck({
        clientName: estimate.clientName,
        companyName: estimate.companyName,
        contactName: estimate.contactName,
        services: estimate.services ?? [],
      }),
    };
  }
  if (documentType !== "presentation") throw new DeckDocumentError("Unknown document type");
  const presentation = id ? await storage.getPresentation(id) : await storage.getPresentationBySlug(slug!);
  if (!presentation) throw new DeckDocumentError("Presentation not found", 404);
  return {
    documentType,
    documentId: presentation.id,
    slug: presentation.slug,
    title: presentation.title,
    legacyDeck: () => presentationToDeck(presentation.slides ?? []),
  };
}

export interface CurrentDeck {
  deck: Deck;
  revision: number;
  renderer: DeckRenderer;
  stored: boolean;
}

export async function currentDeck(doc: ResolvedDocument): Promise<CurrentDeck> {
  const stored = await getDeck(doc.documentType, doc.documentId);
  if (stored) return { deck: stored.deck, revision: stored.revision, renderer: stored.renderer, stored: true };
  return { deck: doc.legacyDeck(), revision: 0, renderer: "legacy", stored: false };
}

/** Public path that shows the new renderer for this document, even before the switch. */
export function previewPath(doc: ResolvedDocument): string {
  const path = doc.documentType === "estimate" ? "e" : "p";
  return `/${path}/${encodeURIComponent(doc.slug)}?slides=1`;
}

function issueKey(issue: DeckIssue): string {
  return `${issue.code}|${issue.slideId ?? ""}|${issue.path ?? ""}|${issue.message}`;
}

/** Errors present after an edit that were not there before it. */
export function introducedErrors(before: DeckValidation, after: DeckValidation): DeckIssue[] {
  const existing = new Set(before.issues.filter((i) => i.severity === "error").map(issueKey));
  return after.issues.filter((i) => i.severity === "error" && !existing.has(issueKey(i)));
}

export type GuardedSave =
  | { saved: true; stored: StoredDeck; validation: DeckValidation }
  | { saved: false; revision: number; issues: DeckIssue[]; validation: DeckValidation };

/**
 * Saves a new deck unless it adds validation errors the current deck does not
 * have. Old content with known issues can still be edited a piece at a time.
 */
export async function saveDeckGuarded(input: {
  doc: ResolvedDocument;
  current: CurrentDeck;
  deck: unknown;
  baseRevision: number;
  source: DeckRevisionSource;
  actor?: string | null;
  summary?: string | null;
}): Promise<GuardedSave> {
  const after = validateDeck(input.deck);
  const introduced = introducedErrors(validateDeck(input.current.deck), after);
  if (introduced.length) return { saved: false, revision: input.current.revision, issues: introduced, validation: after };
  const stored = await saveDeck({
    documentType: input.doc.documentType,
    documentId: input.doc.documentId,
    deck: input.deck,
    baseRevision: input.baseRevision,
    source: input.source,
    actor: input.actor,
    summary: input.summary,
  });
  return { saved: true, stored, validation: after };
}

/**
 * Deck fields for a public page: sent when the document was switched to the
 * new viewer, or when the page asks for a preview with ?slides=1 (before the
 * first save the preview shows the legacy content converted). Any failure,
 * such as the tables not existing yet, keeps the legacy viewer.
 */
export async function publicDeckFields(
  documentType: DeckDocumentType,
  documentId: string,
  preview: boolean,
  legacyDeck: () => Deck,
): Promise<{ deck: Deck; renderer: "slides" } | { deck?: never; renderer?: never }> {
  try {
    const stored = await getDeck(documentType, documentId);
    if (stored && (stored.renderer === "slides" || preview) && hasVisibleDeckSlides(stored.deck)) {
      return { deck: stored.deck, renderer: "slides" };
    }
    if (!stored && preview) {
      const deck = legacyDeck();
      if (hasVisibleDeckSlides(deck)) return { deck, renderer: "slides" };
    }
  } catch (err) {
    console.warn(`[decks] ${documentType} ${documentId} deck lookup failed, using the legacy viewer:`, err instanceof Error ? err.message : err);
  }
  return {};
}
