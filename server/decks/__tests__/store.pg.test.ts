// This suite drops public.deck_documents / deck_revisions. Disposable Postgres only.
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import type { Deck } from "#shared/slides/schema.js";

describe(
  "deck store on Postgres",
  {
    skip:
      process.env.WHITEBOARDS_PG_TEST !== "1" &&
      "use npm run test:pg with a disposable DATABASE_URL",
  },
  () => {
    let pool: typeof import("../../db.js").pool;
    let store: typeof import("../store.js");
    const deck = (title: string): Deck => ({
      version: 1,
      slides: [{ id: "s1", kind: "info", title: { en: title }, blocks: [] }],
    });

    before(async () => {
      ({ pool } = await import("../../db.js"));
      for (const role of ["service_role", "anon", "authenticated"])
        await pool.query(`DO $$ BEGIN CREATE ROLE ${role}; EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
      await pool.query("DROP TABLE IF EXISTS public.deck_revisions, public.deck_documents CASCADE");
      const migration = await readFile(
        new URL("../../../supabase/migrations/20261207190000_slide_decks.sql", import.meta.url),
        "utf8",
      );
      await pool.query(migration);
      await pool.query(migration); // Idempotent deployment.
      store = await import("../store.js");
    });

    after(async () => {
      await pool.end();
    });

    it("creates, updates and records every revision", async () => {
      const created = await store.saveDeck({ documentType: "estimate", documentId: "1", deck: deck("First"), baseRevision: 0, source: "mcp", actor: "test" });
      assert.equal(created.revision, 1);
      assert.equal(created.renderer, "legacy");
      const updated = await store.saveDeck({ documentType: "estimate", documentId: "1", deck: deck("Second"), baseRevision: 1, source: "admin" });
      assert.equal(updated.revision, 2);
      assert.equal((await store.getDeck("estimate", "1"))?.deck.slides[0].title?.en, "Second");
      const history = await store.listDeckRevisions("estimate", "1");
      assert.deepEqual(history.map((r) => [r.revision, r.source]), [[2, "admin"], [1, "mcp"]]);
    });

    it("rejects a stale base revision and a second create", async () => {
      await assert.rejects(
        store.saveDeck({ documentType: "estimate", documentId: "1", deck: deck("Stale"), baseRevision: 1, source: "admin" }),
        (error: unknown) => error instanceof store.DeckConflictError && error.currentRevision === 2,
      );
      await assert.rejects(
        store.saveDeck({ documentType: "estimate", documentId: "1", deck: deck("Again"), baseRevision: 0, source: "admin" }),
        store.DeckConflictError,
      );
      await assert.rejects(
        store.saveDeck({ documentType: "estimate", documentId: "missing", deck: deck("X"), baseRevision: 3, source: "admin" }),
        store.DeckNotFoundError,
      );
      // Nothing was written by the rejected saves.
      assert.equal((await store.listDeckRevisions("estimate", "1")).length, 2);
    });

    it("rejects invalid decks before touching the database", async () => {
      await assert.rejects(store.saveDeck({ documentType: "estimate", documentId: "2", deck: { version: 1, slides: [{ id: "x" }] }, baseRevision: 0, source: "mcp" }));
      assert.equal(await store.getDeck("estimate", "2"), null);
    });

    it("restores an old revision as a new one and keeps history", async () => {
      const restored = await store.restoreDeckRevision({ documentType: "estimate", documentId: "1", revision: 1, baseRevision: 2, actor: "test" });
      assert.equal(restored.revision, 3);
      assert.equal(restored.deck.slides[0].title?.en, "First");
      const history = await store.listDeckRevisions("estimate", "1");
      assert.deepEqual(history.map((r) => r.revision), [3, 2, 1]);
      assert.equal(history[0].source, "restore");
    });

    it("locks legacy content edits once a document has a deck", async () => {
      const { assertLegacyContentEditable, DeckLockedError } = await import("../lock.js");
      const services = [{ title: "A" }];
      // Same content (e.g. the admin dialog resaving the client name) passes.
      await assertLegacyContentEditable("estimate", "1", services, [{ title: "A" }]);
      await assertLegacyContentEditable("estimate", "1", services, undefined);
      // Key order and null-vs-missing fields are not content changes.
      await assertLegacyContentEditable("estimate", "1", [{ title: "A", price: "$1", note: null }], [{ price: "$1", title: "A", features: [] }]);
      await assert.rejects(assertLegacyContentEditable("estimate", "1", services, [{ title: "B" }]), DeckLockedError);
      // Documents without a deck stay editable.
      await assertLegacyContentEditable("estimate", "999", services, [{ title: "B" }]);
    });

    it("switches the renderer per document without a new revision", async () => {
      const switched = await store.setDeckRenderer("estimate", "1", "slides");
      assert.equal(switched.renderer, "slides");
      assert.equal(switched.revision, 3);
      await assert.rejects(store.setDeckRenderer("presentation", "nope", "slides"), store.DeckNotFoundError);
    });
  },
);
