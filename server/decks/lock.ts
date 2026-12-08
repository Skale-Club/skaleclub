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

/** Throws DeckLockedError when `next` changes legacy content of a document that has a deck. */
export async function assertLegacyContentEditable(
  documentType: DeckDocumentType,
  documentId: string,
  current: unknown,
  next: unknown,
): Promise<void> {
  if (next === undefined) return;
  if (JSON.stringify(current ?? null) === JSON.stringify(next)) return;
  let hasDeck = false;
  try {
    hasDeck = Boolean(await getDeck(documentType, documentId));
  } catch (err) {
    // Deck tables missing or unreachable: nothing can be locked yet.
    console.warn("[decks] lock check skipped:", err instanceof Error ? err.message : err);
  }
  if (hasDeck) throw new DeckLockedError(documentType);
}
