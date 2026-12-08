import { sql } from "drizzle-orm";
import { db } from "../db.js";
import type { TaskResult } from "../lib/contentFixes.js";

// deck_documents and deck_revisions (supabase/migrations/20261207190000_slide_decks.sql).
// The deploy never runs migrations, so the same idempotent, additive DDL
// applies itself as a bootstrap task. Legacy tables are not touched.
export const DECK_TABLES_DDL = [
  sql`CREATE TABLE IF NOT EXISTS public.deck_documents (
    document_type text NOT NULL CHECK (document_type IN ('estimate', 'presentation')),
    document_id text NOT NULL,
    deck jsonb NOT NULL,
    revision integer NOT NULL DEFAULT 1 CHECK (revision >= 1),
    renderer text NOT NULL DEFAULT 'legacy' CHECK (renderer IN ('legacy', 'slides')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (document_type, document_id)
  )`,
  sql`CREATE TABLE IF NOT EXISTS public.deck_revisions (
    id serial PRIMARY KEY,
    document_type text NOT NULL CHECK (document_type IN ('estimate', 'presentation')),
    document_id text NOT NULL,
    revision integer NOT NULL CHECK (revision >= 1),
    deck jsonb NOT NULL,
    source text NOT NULL CHECK (source IN ('admin', 'mcp', 'system', 'restore')),
    actor text,
    summary text,
    created_at timestamptz NOT NULL DEFAULT now()
  )`,
  sql`CREATE UNIQUE INDEX IF NOT EXISTS deck_revisions_document_revision_idx ON public.deck_revisions(document_type, document_id, revision)`,
  sql`CREATE INDEX IF NOT EXISTS deck_revisions_created_at_idx ON public.deck_revisions(created_at DESC)`,
  sql`ALTER TABLE public.deck_documents ENABLE ROW LEVEL SECURITY`,
  sql`ALTER TABLE public.deck_revisions ENABLE ROW LEVEL SECURITY`,
  sql`DO $$
  DECLARE t text;
  BEGIN
    FOREACH t IN ARRAY ARRAY['deck_documents', 'deck_revisions'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
      END IF;
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        EXECUTE format('REVOKE ALL ON public.%I FROM authenticated', t);
      END IF;
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
        EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
        EXECUTE format('DROP POLICY IF EXISTS service_role_all_access ON public.%I', t);
        EXECUTE format('CREATE POLICY service_role_all_access ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)', t);
      END IF;
    END LOOP;
  END $$`,
];

export async function ensureDeckTables(): Promise<TaskResult> {
  await db.transaction(async (tx) => {
    for (const statement of DECK_TABLES_DDL) await tx.execute(statement);
  });
  return { done: true, notes: ["deck_documents and deck_revisions tables, indexes and RLS policy in place"] };
}
