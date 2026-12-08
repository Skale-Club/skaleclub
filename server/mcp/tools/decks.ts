import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { lookup } from "node:dns/promises";
import { lookup as lookupCallback, type LookupAddress } from "node:dns";
import { request as httpsRequest } from "node:https";
import { isIP, type LookupFunction } from "node:net";
import { createHash } from "node:crypto";
import { z } from "zod";
import { storage } from "../../storage.js";
import type { createAuditLog } from "../../lib/mcp-storage.js";
import {
  DeckConflictError,
  DeckNotFoundError,
  getDeck,
  listDeckRevisions,
  restoreDeckRevision,
  setDeckRenderer,
} from "../../decks/store.js";
import {
  currentDeck,
  previewPath,
  resolveDocument,
  saveDeckGuarded,
  type ResolvedDocument,
} from "../../decks/documents.js";
import { deckSchema, type Deck } from "#shared/slides/schema.js";
import { validateDeck } from "#shared/slides/validate.js";
import * as ops from "#shared/slides/ops.js";
import { DECK_RENDERERS, type DeckDocumentType } from "#shared/schema/decks.js";

type AuditFn = typeof createAuditLog;

/**
 * Granular deck tools (slide system, phase 4). Every edit reads the current
 * deck, applies one operation from shared/slides/ops.ts, validates and saves a
 * new revision. Documents without a stored deck start from the legacy content
 * converted on the fly (revision 0); the first save creates the row and leaves
 * the public page on the legacy renderer until decks_set_renderer flips it.
 */

const jsonStringOrValue = <T extends z.ZodTypeAny>(schema: T) =>
  z.preprocess((val) => {
    if (typeof val === "string") {
      try { return JSON.parse(val); } catch { return val; }
    }
    return val;
  }, schema);

const docShape = {
  documentType: z.enum(["estimate", "presentation"]).describe("estimate or presentation"),
  id: z.string().optional().describe("Estimate id (number) or presentation id (UUID)"),
  slug: z.string().optional().describe("Public slug, used when id is not given"),
};

const baseRevisionParam = z.number().int().min(0).optional()
  .describe("Revision you read (from decks_get). When given, the edit fails if the deck changed since.");
const summaryParam = z.string().max(200).optional().describe("Short note stored with the revision");

class ToolError extends Error {}

async function siteOrigin(): Promise<string> {
  try {
    const settings = await storage.getCompanySettings();
    if (settings?.seoCanonicalUrl) return new URL(settings.seoCanonicalUrl).origin;
  } catch {
    // Fall through to the default.
  }
  return "https://skale.club";
}

async function previewUrl(doc: ResolvedDocument): Promise<string> {
  return `${await siteOrigin()}${previewPath(doc)}`;
}

function text(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }] };
}

function errorMessage(err: unknown): string {
  if (err instanceof DeckConflictError) {
    return `${err.message}. Call decks_get again and repeat the edit on the new revision.`;
  }
  if (err instanceof z.ZodError) {
    return err.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ");
  }
  return (err as Error).message;
}

// ─── Image import (SSRF-guarded) ────────────────────────────────────────────

const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

function isPrivateAddress(address: string): boolean {
  if (isIP(address) === 4) {
    const [a, b] = address.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  const v6 = address.toLowerCase();
  if (v6 === "::" || v6 === "::1") return true;
  if (v6.startsWith("::ffff:")) {
    const tail = v6.slice(7);
    // Mapped IPv4 in dotted or hex form: judge the embedded address.
    if (isIP(tail) === 4) return isPrivateAddress(tail);
    const parts = tail.split(":");
    if (parts.length === 2) {
      const hi = parseInt(parts[0], 16);
      const lo = parseInt(parts[1], 16);
      return isPrivateAddress(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
    }
    return true;
  }
  return /^(fc|fd|fe[89ab]|2002:|64:ff9b:)/.test(v6);
}

async function assertPublicHttps(raw: string): Promise<URL> {
  let url: URL;
  try { url = new URL(raw); } catch { throw new ToolError("Invalid URL"); }
  if (url.protocol !== "https:") throw new ToolError("Only https image URLs are allowed");
  if (url.username || url.password) throw new ToolError("URLs with credentials are not allowed");
  if (url.port && url.port !== "443") throw new ToolError("Only the default https port is allowed");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  // Image URLs come with host names; IP literals (including IPv4-mapped IPv6
  // forms such as ::ffff:7f00:1) are refused outright.
  if (isIP(host) || /^[0-9.]+$/.test(host)) throw new ToolError("Use a host name, not an IP address");
  const addresses = await lookup(host, { all: true });
  if (!addresses.length || addresses.some((a) => isPrivateAddress(a.address))) {
    throw new ToolError("The image host resolves to a private address");
  }
  return url;
}

// The connection itself resolves through this lookup, so a host that answers
// the first check with a public address and the connect with a private one
// (DNS rebinding) is still refused.
const guardedLookup: LookupFunction = (hostname, options, callback) => {
  lookupCallback(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, "", 0);
    const list = addresses as LookupAddress[];
    if (!list.length || list.some((a) => isPrivateAddress(a.address))) {
      return callback(new ToolError("The image host resolves to a private address") as NodeJS.ErrnoException, "", 0);
    }
    if (options.all) return callback(null, list);
    return callback(null, list[0].address, list[0].family);
  });
};

type ImageResponse =
  | { kind: "redirect"; status: number; location: string | null }
  | { kind: "image"; bytes: Buffer; contentType: string };

function getImageOnce(url: URL): Promise<ImageResponse> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn: () => void) => { if (!settled) { settled = true; clearTimeout(timer); fn(); } };
    const req = httpsRequest(url, { method: "GET", lookup: guardedLookup, headers: { accept: "image/*", "user-agent": "SkaleClub-ImageImport/1.0" } }, (res) => {
      const status = res.statusCode ?? 0;
      if (status >= 300 && status < 400) {
        res.resume();
        const location = res.headers.location ?? null;
        return finish(() => resolve({ kind: "redirect", status, location }));
      }
      const fail = (message: string) => { res.destroy(); finish(() => reject(new ToolError(message))); };
      if (status < 200 || status >= 300) return fail(`Image fetch failed with status ${status}`);
      const contentType = (res.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
      if (!IMAGE_TYPES[contentType]) return fail(`Not an allowed image type: ${contentType || "unknown"}`);
      if (Number(res.headers["content-length"] ?? 0) > MAX_IMAGE_BYTES) return fail("Image is larger than 8 MB");
      const chunks: Buffer[] = [];
      let size = 0;
      res.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_IMAGE_BYTES) return fail("Image is larger than 8 MB");
        chunks.push(chunk);
      });
      res.on("end", () => finish(() => resolve({ kind: "image", bytes: Buffer.concat(chunks), contentType })));
      res.on("error", (err) => finish(() => reject(err)));
    });
    const timer = setTimeout(() => { req.destroy(); finish(() => reject(new ToolError("Image fetch timed out"))); }, 15_000);
    req.on("error", (err) => finish(() => reject(err instanceof ToolError ? err : new ToolError(`Image fetch failed: ${err.message}`))));
    req.end();
  });
}

async function fetchImage(raw: string): Promise<{ bytes: Buffer; contentType: string }> {
  let url = await assertPublicHttps(raw);
  for (let hop = 0; hop < 4; hop += 1) {
    const res = await getImageOnce(url);
    if (res.kind === "redirect") {
      if (!res.location) throw new ToolError(`Redirect without location (${res.status})`);
      url = await assertPublicHttps(new URL(res.location, url).href);
      continue;
    }
    return { bytes: res.bytes, contentType: res.contentType };
  }
  throw new ToolError("Too many redirects");
}

// ─── Tools ──────────────────────────────────────────────────────────────────

export function registerDeckTools(server: McpServer, audit: AuditFn, tokenId: string, tokenPrefix: string, ip: string) {
  const actor = `mcp:${tokenPrefix}`;

  async function run(
    toolName: string,
    action: "read" | "update",
    target: { documentType: DeckDocumentType; id?: string; slug?: string },
    body: (doc: ResolvedDocument) => Promise<unknown>,
  ) {
    try {
      const doc = await resolveDocument(target.documentType, target.id, target.slug);
      const result = await body(doc);
      await audit({ tokenId, tokenPrefix, toolName, targetType: `deck:${doc.documentType}`, targetId: doc.documentId, action, result: "success", ipAddress: ip });
      return text(result);
    } catch (err) {
      const msg = errorMessage(err);
      await audit({ tokenId, tokenPrefix, toolName, action, result: "error", errorMessage: msg, ipAddress: ip });
      return text({ error: msg });
    }
  }

  /** Applies one operation to the current deck and saves it as a new revision. */
  async function edit(
    doc: ResolvedDocument,
    baseRevision: number | undefined,
    summary: string | undefined,
    apply: (deck: Deck) => Deck,
  ) {
    const current = await currentDeck(doc);
    if (baseRevision !== undefined && baseRevision !== current.revision) throw new DeckConflictError(current.revision);
    const result = await saveDeckGuarded({
      doc,
      current,
      deck: apply(current.deck),
      baseRevision: current.revision,
      source: "mcp",
      actor,
      summary: summary ?? null,
    });
    if (!result.saved) {
      return { saved: false, revision: result.revision, error: "The edit adds validation errors; nothing was saved", issues: result.issues };
    }
    return {
      saved: true,
      revision: result.stored.revision,
      renderer: result.stored.renderer,
      previewUrl: await previewUrl(doc),
      validation: result.validation,
    };
  }

  server.tool(
    "decks_get",
    "Get the slide deck of an estimate or presentation: slides with ids, kinds and blocks, the revision to pass back on edits, the public renderer and a preview URL that shows the new renderer. A document with no saved deck returns its legacy content converted (revision 0). Every client-facing text is {en, pt?}. Inline markdown: **bold**, *italic*, [label](https://...).",
    { ...docShape, includeValidation: z.boolean().optional() },
    async ({ documentType, id, slug, includeValidation = true }) => run("decks_get", "read", { documentType, id, slug }, async (doc) => {
      const current = await currentDeck(doc);
      return {
        documentType: doc.documentType,
        documentId: doc.documentId,
        title: doc.title,
        revision: current.revision,
        stored: current.stored,
        renderer: current.renderer,
        previewUrl: await previewUrl(doc),
        deck: current.deck,
        validation: includeValidation ? validateDeck(current.deck) : undefined,
      };
    }),
  );

  server.tool(
    "decks_schema",
    "JSON Schema of a deck (slides, kinds and every block type). Read it before building slides or blocks by hand.",
    {},
    async () => {
      await audit({ tokenId, tokenPrefix, toolName: "decks_schema", action: "read", result: "success", ipAddress: ip });
      return text(z.toJSONSchema(deckSchema, { io: "input", target: "draft-7" }));
    },
  );

  server.tool(
    "decks_validate",
    "Check a deck against the copy and layout rules (em-dash, banned words, missing Portuguese, length budgets, price placement, comparison shape, repeated text). Pass `deck` to check a draft, or omit it to check the saved deck.",
    { ...docShape, deck: jsonStringOrValue(z.unknown()).optional(), requirePt: z.boolean().optional() },
    async ({ documentType, id, slug, deck, requirePt }) => run("decks_validate", "read", { documentType, id, slug }, async (doc) => {
      const target = deck ?? (await currentDeck(doc)).deck;
      return validateDeck(target, { requirePt });
    }),
  );

  server.tool(
    "decks_save",
    "Replace the whole deck. Use the granular tools for small changes. New schema or rule errors block the save (errors the saved deck already had do not); warnings are returned.",
    { ...docShape, deck: jsonStringOrValue(z.unknown()), baseRevision: z.number().int().min(0).describe("Revision you read; 0 when none is stored"), summary: summaryParam },
    async ({ documentType, id, slug, deck, baseRevision, summary }) => run("decks_save", "update", { documentType, id, slug }, async (doc) => {
      const current = await currentDeck(doc);
      if (baseRevision !== current.revision) throw new DeckConflictError(current.revision);
      const result = await saveDeckGuarded({ doc, current, deck, baseRevision, source: "mcp", actor, summary: summary ?? null });
      if (!result.saved) return { saved: false, error: "The deck adds validation errors; nothing was saved", issues: result.issues, validation: result.validation };
      return { saved: true, revision: result.stored.revision, renderer: result.stored.renderer, previewUrl: await previewUrl(doc), validation: result.validation };
    }),
  );

  server.tool(
    "decks_slide_add",
    "Add one slide. `slide` needs kind (cover, section, service, option, info, comparison, terms, media, quote, stats, closing) and may have kicker, title, subtitle, blocks, style, hidden, note. An id is generated when missing. `index` is the 0-based position (default: end).",
    { ...docShape, slide: jsonStringOrValue(z.record(z.string(), z.unknown())), index: z.number().int().min(0).optional(), baseRevision: baseRevisionParam, summary: summaryParam },
    async ({ documentType, id, slug, slide, index, baseRevision, summary }) => run("decks_slide_add", "update", { documentType, id, slug }, (doc) =>
      edit(doc, baseRevision, summary ?? "Add slide", (deck) => ops.addSlide(deck, slide, index))),
  );

  server.tool(
    "decks_slide_update",
    "Change fields of one slide (kind, kicker, title, subtitle, blocks, style, hidden, source, note). Shallow patch: given keys replace the old value, null removes an optional field. Use the block tools to change one block.",
    { ...docShape, slideId: z.string(), patch: jsonStringOrValue(z.record(z.string(), z.unknown())), baseRevision: baseRevisionParam, summary: summaryParam },
    async ({ documentType, id, slug, slideId, patch, baseRevision, summary }) => run("decks_slide_update", "update", { documentType, id, slug }, (doc) =>
      edit(doc, baseRevision, summary ?? `Update slide ${slideId}`, (deck) => ops.updateSlide(deck, slideId, patch as never))),
  );

  server.tool(
    "decks_slide_move",
    "Move one slide to a 0-based position.",
    { ...docShape, slideId: z.string(), toIndex: z.number().int().min(0), baseRevision: baseRevisionParam, summary: summaryParam },
    async ({ documentType, id, slug, slideId, toIndex, baseRevision, summary }) => run("decks_slide_move", "update", { documentType, id, slug }, (doc) =>
      edit(doc, baseRevision, summary ?? `Move slide ${slideId} to ${toIndex}`, (deck) => ops.moveSlide(deck, slideId, toIndex))),
  );

  server.tool(
    "decks_slide_remove",
    "Remove one slide. History keeps it; decks_revision_restore brings it back.",
    { ...docShape, slideId: z.string(), baseRevision: baseRevisionParam, summary: summaryParam },
    async ({ documentType, id, slug, slideId, baseRevision, summary }) => run("decks_slide_remove", "update", { documentType, id, slug }, (doc) =>
      edit(doc, baseRevision, summary ?? `Remove slide ${slideId}`, (deck) => ops.removeSlide(deck, slideId))),
  );

  server.tool(
    "decks_slide_duplicate",
    "Copy one slide with new ids, placed right after it (or at `index`).",
    { ...docShape, slideId: z.string(), index: z.number().int().min(0).optional(), baseRevision: baseRevisionParam, summary: summaryParam },
    async ({ documentType, id, slug, slideId, index, baseRevision, summary }) => run("decks_slide_duplicate", "update", { documentType, id, slug }, (doc) =>
      edit(doc, baseRevision, summary ?? `Duplicate slide ${slideId}`, (deck) => ops.duplicateSlide(deck, slideId, index))),
  );

  server.tool(
    "decks_block_add",
    "Add one block to a slide. Types: text {text}, bullets {items[]}, price {amount, note?, placement}, image {src, alt, caption?, href?, position left|right|top|bottom|background|full, fit, focus?}, video {src, position}, reference {url, title, caption?, thumbnailUrl?}, comparison {columns[], rows[], priceRow}, stats {items[]}, quote {text, attribution?}, button {label, href}. Texts are {en, pt?}.",
    { ...docShape, slideId: z.string(), block: jsonStringOrValue(z.record(z.string(), z.unknown())), index: z.number().int().min(0).optional(), baseRevision: baseRevisionParam, summary: summaryParam },
    async ({ documentType, id, slug, slideId, block, index, baseRevision, summary }) => run("decks_block_add", "update", { documentType, id, slug }, (doc) =>
      edit(doc, baseRevision, summary ?? `Add block to ${slideId}`, (deck) => ops.addBlock(deck, slideId, block, index))),
  );

  server.tool(
    "decks_block_update",
    "Change fields of one block (not id or type). Shallow patch: given keys replace the old value, null removes an optional field.",
    { ...docShape, slideId: z.string(), blockId: z.string(), patch: jsonStringOrValue(z.record(z.string(), z.unknown())), baseRevision: baseRevisionParam, summary: summaryParam },
    async ({ documentType, id, slug, slideId, blockId, patch, baseRevision, summary }) => run("decks_block_update", "update", { documentType, id, slug }, (doc) =>
      edit(doc, baseRevision, summary ?? `Update block ${blockId}`, (deck) => ops.updateBlock(deck, slideId, blockId, patch))),
  );

  server.tool(
    "decks_block_move",
    "Move one block to a 0-based position inside its slide.",
    { ...docShape, slideId: z.string(), blockId: z.string(), toIndex: z.number().int().min(0), baseRevision: baseRevisionParam, summary: summaryParam },
    async ({ documentType, id, slug, slideId, blockId, toIndex, baseRevision, summary }) => run("decks_block_move", "update", { documentType, id, slug }, (doc) =>
      edit(doc, baseRevision, summary ?? `Move block ${blockId}`, (deck) => ops.moveBlock(deck, slideId, blockId, toIndex))),
  );

  server.tool(
    "decks_block_remove",
    "Remove one block from a slide.",
    { ...docShape, slideId: z.string(), blockId: z.string(), baseRevision: baseRevisionParam, summary: summaryParam },
    async ({ documentType, id, slug, slideId, blockId, baseRevision, summary }) => run("decks_block_remove", "update", { documentType, id, slug }, (doc) =>
      edit(doc, baseRevision, summary ?? `Remove block ${blockId}`, (deck) => ops.removeBlock(deck, slideId, blockId))),
  );

  server.tool(
    "decks_revisions_list",
    "List saved revisions of a deck, newest first (revision, source, actor, summary, date).",
    { ...docShape, limit: z.number().int().min(1).max(100).optional() },
    async ({ documentType, id, slug, limit }) => run("decks_revisions_list", "read", { documentType, id, slug }, async (doc) =>
      listDeckRevisions(doc.documentType, doc.documentId, limit)),
  );

  server.tool(
    "decks_revision_restore",
    "Restore an old revision. It is saved as a new revision; history is never rewritten.",
    { ...docShape, revision: z.number().int().min(1), baseRevision: z.number().int().min(1).describe("Current revision you read") },
    async ({ documentType, id, slug, revision, baseRevision }) => run("decks_revision_restore", "update", { documentType, id, slug }, async (doc) => {
      const restored = await restoreDeckRevision({ documentType: doc.documentType, documentId: doc.documentId, revision, baseRevision, actor });
      return { revision: restored.revision, renderer: restored.renderer, previewUrl: await previewUrl(doc) };
    }),
  );

  server.tool(
    "decks_set_renderer",
    "Choose which viewer the public page uses: 'slides' (new renderer, from the saved deck) or 'legacy'. Needs a saved deck. Check the preview URL first; going to 'slides' is blocked while the deck has validation errors.",
    { ...docShape, renderer: z.enum(DECK_RENDERERS) },
    async ({ documentType, id, slug, renderer }) => run("decks_set_renderer", "update", { documentType, id, slug }, async (doc) => {
      const stored = await getDeck(doc.documentType, doc.documentId);
      if (!stored) throw new DeckNotFoundError(doc.documentType, doc.documentId);
      if (renderer === "slides") {
        const validation = validateDeck(stored.deck);
        if (!validation.ok) return { switched: false, error: "Fix the validation errors first", validation };
      }
      const switched = await setDeckRenderer(doc.documentType, doc.documentId, renderer);
      return { switched: true, renderer: switched.renderer, revision: switched.revision };
    }),
  );

  server.tool(
    "decks_image_import",
    "Copy an image from a public https URL into Skale Club storage and return the stored URL to use as an image block src or reference thumbnail. JPEG, PNG, WebP, GIF or AVIF up to 8 MB.",
    { url: z.string().url() },
    async ({ url }) => {
      try {
        const { bytes, contentType } = await fetchImage(url);
        const { putInStorage } = await import("../../lib/contentFixes.js");
        const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 24);
        const storedUrl = await putInStorage(`slides/${hash}.${IMAGE_TYPES[contentType]}`, bytes, contentType);
        await audit({ tokenId, tokenPrefix, toolName: "decks_image_import", action: "create", result: "success", ipAddress: ip });
        return text({ url: storedUrl, contentType, bytes: bytes.length });
      } catch (err) {
        const msg = errorMessage(err);
        await audit({ tokenId, tokenPrefix, toolName: "decks_image_import", action: "create", result: "error", errorMessage: msg, ipAddress: ip });
        return text({ error: msg });
      }
    },
  );
}
