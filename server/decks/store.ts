import { pool } from "../db.js";
import type { PoolClient } from "pg";
import { deckSchema, hasVisibleDeckSlides, type Deck } from "#shared/slides/schema.js";
import type {
  DeckDocumentType,
  DeckRenderer,
  DeckRevisionSource,
} from "#shared/schema/decks.js";

/**
 * Deck persistence with history and optimistic concurrency.
 *
 * Every save names the revision it was based on. A stale base is rejected with
 * DeckConflictError, so the admin editor and MCP never overwrite each other
 * silently. Each accepted save writes a full snapshot to deck_revisions.
 */

export class DeckConflictError extends Error {
  constructor(readonly currentRevision: number) {
    super(`Deck changed since revision you edited; current revision is ${currentRevision}`);
    this.name = "DeckConflictError";
  }
}

export class DeckNotFoundError extends Error {
  constructor(readonly documentType: DeckDocumentType, readonly documentId: string, readonly revision?: number) {
    super(revision ? `Revision ${revision} not found` : "Deck not found");
    this.name = "DeckNotFoundError";
  }
}

export class EmptyPublishedDeckError extends Error {
  constructor() {
    super("A published deck needs at least one visible slide");
    this.name = "EmptyPublishedDeckError";
  }
}

export interface StoredDeck {
  documentType: DeckDocumentType;
  documentId: string;
  deck: Deck;
  revision: number;
  renderer: DeckRenderer;
  updatedAt: Date;
}

export interface DeckRevisionSummary {
  revision: number;
  source: DeckRevisionSource;
  actor: string | null;
  summary: string | null;
  createdAt: Date;
}

export interface SaveDeckInput {
  documentType: DeckDocumentType;
  documentId: string;
  deck: unknown;
  /** Revision the edit started from; 0 creates the deck. */
  baseRevision: number;
  source: DeckRevisionSource;
  actor?: string | null;
  summary?: string | null;
}

type Row = Record<string, unknown>;

function toStored(row: Row): StoredDeck {
  return {
    documentType: row.document_type as DeckDocumentType,
    documentId: row.document_id as string,
    deck: row.deck as Deck,
    revision: Number(row.revision),
    renderer: row.renderer as DeckRenderer,
    updatedAt: new Date(row.updated_at as string),
  };
}

export async function getDeck(documentType: DeckDocumentType, documentId: string): Promise<StoredDeck | null> {
  const { rows } = await pool.query(
    "SELECT * FROM public.deck_documents WHERE document_type = $1 AND document_id = $2",
    [documentType, documentId],
  );
  return rows[0] ? toStored(rows[0]) : null;
}

async function inDeckTransaction<T>(run: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await run(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function saveDeck(input: SaveDeckInput): Promise<StoredDeck> {
  const deck = deckSchema.parse(input.deck);
  return inDeckTransaction(async (client) => {
    let row: Row | undefined;
    if (input.baseRevision === 0) {
      const inserted = await client.query(
        `INSERT INTO public.deck_documents (document_type, document_id, deck, revision)
         VALUES ($1, $2, $3, 1)
         ON CONFLICT (document_type, document_id) DO NOTHING
         RETURNING *`,
        [input.documentType, input.documentId, JSON.stringify(deck)],
      );
      row = inserted.rows[0];
    } else {
      if (!hasVisibleDeckSlides(deck)) {
        const { rows: current } = await client.query<{ renderer: DeckRenderer; revision: number }>(
          "SELECT renderer, revision FROM public.deck_documents WHERE document_type = $1 AND document_id = $2 FOR UPDATE",
          [input.documentType, input.documentId],
        );
        if (!current[0]) throw new DeckNotFoundError(input.documentType, input.documentId);
        const currentRevision = Number(current[0].revision);
        if (currentRevision !== input.baseRevision) throw new DeckConflictError(currentRevision);
        if (current[0].renderer === "slides") throw new EmptyPublishedDeckError();
      }
      const updated = await client.query(
        `UPDATE public.deck_documents
            SET deck = $3, revision = revision + 1, updated_at = now()
          WHERE document_type = $1 AND document_id = $2 AND revision = $4
          RETURNING *`,
        [input.documentType, input.documentId, JSON.stringify(deck), input.baseRevision],
      );
      row = updated.rows[0];
    }
    if (!row) {
      const current = await client.query(
        "SELECT revision FROM public.deck_documents WHERE document_type = $1 AND document_id = $2",
        [input.documentType, input.documentId],
      );
      if (!current.rows[0]) throw new DeckNotFoundError(input.documentType, input.documentId);
      throw new DeckConflictError(Number(current.rows[0].revision));
    }
    await client.query(
      `INSERT INTO public.deck_revisions (document_type, document_id, revision, deck, source, actor, summary)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [input.documentType, input.documentId, row.revision, JSON.stringify(deck), input.source, input.actor ?? null, input.summary ?? null],
    );
    return toStored(row);
  });
}

export async function listDeckRevisions(documentType: DeckDocumentType, documentId: string, limit = 50): Promise<DeckRevisionSummary[]> {
  const { rows } = await pool.query(
    `SELECT revision, source, actor, summary, created_at FROM public.deck_revisions
      WHERE document_type = $1 AND document_id = $2
      ORDER BY revision DESC LIMIT $3`,
    [documentType, documentId, Math.min(Math.max(limit, 1), 200)],
  );
  return rows.map((row) => ({
    revision: Number(row.revision),
    source: row.source as DeckRevisionSource,
    actor: (row.actor as string | null) ?? null,
    summary: (row.summary as string | null) ?? null,
    createdAt: new Date(row.created_at as string),
  }));
}

export async function getDeckRevision(documentType: DeckDocumentType, documentId: string, revision: number): Promise<Deck> {
  const { rows } = await pool.query(
    "SELECT deck FROM public.deck_revisions WHERE document_type = $1 AND document_id = $2 AND revision = $3",
    [documentType, documentId, revision],
  );
  if (!rows[0]) throw new DeckNotFoundError(documentType, documentId, revision);
  return rows[0].deck as Deck;
}

/** Saves an old revision as the newest one; history is never rewritten. */
export async function restoreDeckRevision(input: {
  documentType: DeckDocumentType;
  documentId: string;
  revision: number;
  baseRevision: number;
  actor?: string | null;
}): Promise<StoredDeck> {
  const deck = await getDeckRevision(input.documentType, input.documentId, input.revision);
  return saveDeck({
    documentType: input.documentType,
    documentId: input.documentId,
    deck,
    baseRevision: input.baseRevision,
    source: "restore",
    actor: input.actor,
    summary: `Restored revision ${input.revision}`,
  });
}

/** Switches the public viewer for one document; does not create a revision. */
export async function setDeckRenderer(documentType: DeckDocumentType, documentId: string, renderer: DeckRenderer): Promise<StoredDeck> {
  return inDeckTransaction(async (client) => {
    if (renderer === "slides") {
      const { rows: current } = await client.query<{ deck: Deck }>(
        "SELECT deck FROM public.deck_documents WHERE document_type = $1 AND document_id = $2 FOR UPDATE",
        [documentType, documentId],
      );
      if (!current[0]) throw new DeckNotFoundError(documentType, documentId);
      if (!hasVisibleDeckSlides(current[0].deck)) throw new EmptyPublishedDeckError();
    }
    const { rows } = await client.query(
      `UPDATE public.deck_documents SET renderer = $3, updated_at = now()
        WHERE document_type = $1 AND document_id = $2 RETURNING *`,
      [documentType, documentId, renderer],
    );
    if (!rows[0]) throw new DeckNotFoundError(documentType, documentId);
    return toStored(rows[0]);
  });
}
