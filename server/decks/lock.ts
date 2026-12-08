import { getDeck } from "./store.js";
import type { DeckDocumentType } from "#shared/schema/decks.js";

/**
 * Sync rule (owner decision 2026-12-07): once a document has a saved deck, the
 * deck is the source of truth for its slides. Legacy content edits (estimate
 * services, presentation slides) are refused instead of silently drifting from
 * the deck; other fields (client name, slug, access code) stay editable.
 * Delete the deck row to return a document to the legacy editors.
 */
export class DeckLockedError extends Error {
  readonly status = 409;
  constructor(readonly documentType: DeckDocumentType) {
    super(
      documentType === "estimate"
        ? "This estimate's slides are edited in the slide editor (Edit slides) or with the decks_* MCP tools; its services can no longer be changed here."
        : "This presentation's slides are edited in the slide editor (Edit slides) or with the decks_* MCP tools; its legacy slides can no longer be changed here.",
    );
    this.name = "DeckLockedError";
  }
}

/**
 * Key-order-independent form for comparing legacy content: jsonb returns keys
 * in its own order and zod parses emit schema order, so the same services
 * must compare equal. Missing, undefined, null and empty-array object fields
 * (schema defaults such as features: []) are treated alike: none shows on a slide.
 */
export function canonicalContent(value: unknown): string {
  const normalize = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(normalize);
    if (v && typeof v === "object") {
      const out: Record<string, unknown> = {};
      for (const key of Object.keys(v as Record<string, unknown>).sort()) {
        const item = (v as Record<string, unknown>)[key];
        if (item === undefined || item === null || (Array.isArray(item) && item.length === 0)) continue;
        out[key] = normalize(item);
      }
      return out;
    }
    return v;
  };
  return JSON.stringify(normalize(value ?? null));
}

/** Internal service identity is not a visible legacy content edit. */
export function canonicalLegacyContent(documentType: DeckDocumentType, value: unknown): string {
  const content = documentType === "estimate" && Array.isArray(value)
    ? value.map((service) => {
      if (!service || typeof service !== "object" || Array.isArray(service)) return service;
      const { trackingId: _trackingId, ...visible } = service;
      return visible;
    })
    : value;
  return canonicalContent(content);
}

/** Throws DeckLockedError when `next` changes legacy content of a document that has a deck. */
export async function assertLegacyContentEditable(
  documentType: DeckDocumentType,
  documentId: string,
  current: unknown,
  next: unknown,
): Promise<void> {
  if (next === undefined) return;
  if (canonicalLegacyContent(documentType, current) === canonicalLegacyContent(documentType, next)) return;
  let hasDeck = false;
  try {
    hasDeck = Boolean(await getDeck(documentType, documentId));
  } catch (err) {
    // Deck tables missing or unreachable: nothing can be locked yet.
    console.warn("[decks] lock check skipped:", err instanceof Error ? err.message : err);
  }
  if (hasDeck) throw new DeckLockedError(documentType);
}
