import { sql } from "drizzle-orm";
import { db } from "../db.js";
import { bootstrapTasksEnabled } from "./runtimeFlags.js";
import { bootstrapTasks } from "#shared/schema.js";
import { ensureWhiteboardsTable } from "./whiteboardsTable.js";
import { ensureDeckTables } from "../decks/table.js";
import { applyContentFixes, applyGameLinksLayout, assignServiceCategories, ensure3dPrintingService, refreshProductCatalogArtwork, refreshServiceImages, syncProductArtwork, type TaskResult } from "./contentFixes.js";

/**
 * Maintenance that used to be "run this script against production" now runs
 * itself: once after every boot (a few seconds after listen, off the request
 * path), on demand from POST /api/admin/bootstrap/run and from the MCP
 * `bootstrap_tasks_run` tool. Nothing in the deploy pipeline applies
 * migrations or scripts, so anything that must reach production has to be
 * able to apply itself.
 *
 * A task returns `done: true` when nothing is left to do and is then skipped
 * on later runs; `done: false` (a site unreachable, no API key yet) keeps it
 * queued for the next boot, with the reason stored for the admin to read.
 */
interface Task {
  name: string;
  description: string;
  run: () => Promise<TaskResult>;
}

const TASKS: Task[] = [
  { name: "content-fixes-2026-09", description: "SEO title/keywords, portfolio hero, links-page placeholders, portfolio order", run: applyContentFixes },
  { name: "service-3d-printing", description: "3D Printing card in Our Services, with packaged editorial image", run: ensure3dPrintingService },
  { name: "service-images-editorial-2026-09", description: "Replace legacy 3D service artwork with the editorial photo set", run: refreshServiceImages },
  { name: "product-catalog-artwork-2026-09", description: "Official product logos, real website captures and verified demo dashboards", run: refreshProductCatalogArtwork },
  // Same function, re-run once for the XmartMenu → Xprout rename (the task above is done in prod).
  { name: "product-catalog-artwork-2026-11-xprout", description: "XmartMenu renamed Xprout: new logo, xprout.app capture and guest-menu preview", run: refreshProductCatalogArtwork },
  { name: "product-artwork", description: "Product icons and photos copied from each X app's own site", run: syncProductArtwork },
  // After service-3d-printing, so the card it adds gets a category too.
  { name: "catalog-categories-2026-09", description: "Explicit catalog category on each Our Services card", run: assignServiceCategories },
  { name: "whiteboards-table-2026-10", description: "Whiteboards table for /admin/whiteboards and the public /w/:slug pages", run: ensureWhiteboardsTable },
  // Same idempotent DDL, re-run once for the version column (the task above is done in prod).
  { name: "whiteboards-version-2026-10", description: "Whiteboards version column, for detecting saves from another tab", run: ensureWhiteboardsTable },
  { name: "slide-decks-tables-2026-12", description: "deck_documents and deck_revisions tables for the shared slide system (additive)", run: ensureDeckTables },
  { name: "links-page-games-2026-12", description: "Links page: SimulaGol in its brand colors, Brasil Showdown as an ordinary link below the strategy call", run: applyGameLinksLayout },
];

let tableReady: Promise<void> | null = null;
function ensureTable(): Promise<void> {
  if (!tableReady) {
    tableReady = db
      .execute(
        sql`CREATE TABLE IF NOT EXISTS "bootstrap_tasks" (
          "name" text PRIMARY KEY,
          "completed_at" timestamptz,
          "last_error" text,
          "notes" text,
          "updated_at" timestamptz NOT NULL DEFAULT now()
        )`,
      )
      .then(() => undefined)
      .catch((err) => {
        tableReady = null;
        throw err;
      });
  }
  return tableReady;
}

export interface BootstrapRunEntry {
  name: string;
  description: string;
  status: "completed" | "pending" | "failed" | "skipped";
  notes: string[];
  error?: string;
}

let running: Promise<BootstrapRunEntry[]> | null = null;

/** Runs every task that is not yet complete (all of them with `force`). Serialised per process. */
export function runBootstrapTasks(opts: { force?: boolean } = {}): Promise<BootstrapRunEntry[]> {
  if (running) return running;
  running = (async () => {
    await ensureTable();
    const rows = await db.select().from(bootstrapTasks);
    const out: BootstrapRunEntry[] = [];
    for (const task of TASKS) {
      const row = rows.find((r) => r.name === task.name);
      if (row?.completedAt && !opts.force) {
        out.push({ name: task.name, description: task.description, status: "skipped", notes: [] });
        continue;
      }
      try {
        const result = await task.run();
        await db
          .insert(bootstrapTasks)
          .values({ name: task.name, completedAt: result.done ? new Date() : null, lastError: null, notes: result.notes.join("\n"), updatedAt: new Date() })
          .onConflictDoUpdate({
            target: bootstrapTasks.name,
            set: { completedAt: result.done ? new Date() : null, lastError: null, notes: result.notes.join("\n"), updatedAt: new Date() },
          });
        out.push({ name: task.name, description: task.description, status: result.done ? "completed" : "pending", notes: result.notes });
        console.log(`[bootstrap] ${task.name}: ${result.done ? "completed" : "pending"}${result.notes.length ? " — " + result.notes.join(" | ") : ""}`);
      } catch (err) {
        const message = (err as Error).message || String(err);
        await db
          .insert(bootstrapTasks)
          .values({ name: task.name, lastError: message, updatedAt: new Date() })
          .onConflictDoUpdate({ target: bootstrapTasks.name, set: { lastError: message, updatedAt: new Date() } })
          .catch(() => undefined);
        out.push({ name: task.name, description: task.description, status: "failed", notes: [], error: message });
        console.error(`[bootstrap] ${task.name} failed:`, err);
      }
    }
    return out;
  })().finally(() => {
    running = null;
  });
  return running;
}

/** Current state of every task, for the admin route and the MCP status tool. */
export async function listBootstrapTasks() {
  await ensureTable();
  const rows = await db.select().from(bootstrapTasks);
  return TASKS.map((task) => {
    const row = rows.find((r) => r.name === task.name);
    return {
      name: task.name,
      description: task.description,
      completedAt: row?.completedAt ?? null,
      lastError: row?.lastError ?? null,
      notes: row?.notes ?? null,
      updatedAt: row?.updatedAt ?? null,
    };
  });
}

/** Called once from server/index.ts after listen; never blocks startup. */
export function scheduleBootstrapTasks(): void {
  // Opt-in: ENABLE_BOOTSTRAP_TASKS=true (a dev server on the prod DB must not self-apply fixes).
  if (!bootstrapTasksEnabled()) return;
  setTimeout(() => {
    runBootstrapTasks().catch((err) => console.error("[bootstrap] run failed:", err));
  }, 5_000).unref();
}
