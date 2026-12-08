import { pgTable, serial, text, integer, jsonb, timestamp, index, uniqueIndex, primaryKey } from "drizzle-orm/pg-core";
import type { Deck } from "../slides/schema.js";

/**
 * Shared slide decks for estimates and presentations (slide system, phase 2).
 *
 * The legacy `estimates.services` and `presentations.slides` columns are never
 * rewritten: a document gets a row here when it moves to the shared model, and
 * deleting that row returns it to the legacy viewer. Mirrors migration
 * 20261207190000_slide_decks.sql.
 */
export const DECK_DOCUMENT_TYPES = ["estimate", "presentation"] as const;
export type DeckDocumentType = (typeof DECK_DOCUMENT_TYPES)[number];

export const DECK_RENDERERS = ["legacy", "slides"] as const;
export type DeckRenderer = (typeof DECK_RENDERERS)[number];

export const DECK_REVISION_SOURCES = ["admin", "mcp", "system", "restore"] as const;
export type DeckRevisionSource = (typeof DECK_REVISION_SOURCES)[number];

/** Current deck of a document. `revision` is the optimistic concurrency token. */
export const deckDocuments = pgTable("deck_documents", {
  documentType: text("document_type").$type<DeckDocumentType>().notNull(),
  /** estimates.id (as text) or presentations.id (uuid). */
  documentId: text("document_id").notNull(),
  deck: jsonb("deck").$type<Deck>().notNull(),
  revision: integer("revision").notNull().default(1),
  /** Which viewer renders the public page; flipped per document after a check. */
  renderer: text("renderer").$type<DeckRenderer>().notNull().default("legacy"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  pk: primaryKey({ columns: [table.documentType, table.documentId] }),
}));

/** Every saved version of a deck, for history and restore. */
export const deckRevisions = pgTable("deck_revisions", {
  id: serial("id").primaryKey(),
  documentType: text("document_type").$type<DeckDocumentType>().notNull(),
  documentId: text("document_id").notNull(),
  revision: integer("revision").notNull(),
  deck: jsonb("deck").$type<Deck>().notNull(),
  source: text("source").$type<DeckRevisionSource>().notNull(),
  /** Who saved it: admin email, MCP client name or "system". */
  actor: text("actor"),
  summary: text("summary"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  documentRevisionIdx: uniqueIndex("deck_revisions_document_revision_idx").on(table.documentType, table.documentId, table.revision),
  createdAtIdx: index("deck_revisions_created_at_idx").on(table.createdAt.desc()),
}));

export type DeckDocument = typeof deckDocuments.$inferSelect;
export type DeckRevision = typeof deckRevisions.$inferSelect;
