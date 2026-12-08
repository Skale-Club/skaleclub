import { z } from "zod";

/**
 * Shared slide model for estimates and presentations.
 *
 * A deck is an ordered list of slides. Each slide has a `kind` (which picks a
 * tested layout preset), optional header fields (kicker, title, subtitle) and
 * an ordered list of blocks that fill the preset's body. Every client-facing
 * string is bilingual: `en` is required, `pt` falls back to `en` when missing.
 *
 * Inline text (text blocks, bullet items, quotes) accepts a small markdown
 * subset: **bold**, *italic* and [label](url). Links are limited to
 * http, https, mailto and tel (see `parseSlideLink`).
 */

export const DECK_SCHEMA_VERSION = 1 as const;

// ─── Primitives ─────────────────────────────────────────────────────────────

export const localizedTextSchema = z.object({
  en: z.string().trim().min(1).max(2000),
  pt: z.string().trim().min(1).max(2000).optional(),
});
export type LocalizedText = z.infer<typeof localizedTextSchema>;

const SAFE_HOST = /^[a-z0-9.-]+$/i;

/** Returns a normalized link target, or null when the URL is not allowed. */
export function parseSlideLink(value: string): string | null {
  const raw = value.trim();
  if (!raw || raw.length > 2048) return null;
  if (/^mailto:[^\s@]+@[^\s@]+$/i.test(raw)) return raw;
  if (/^tel:\+?[0-9().\- ]{3,30}$/i.test(raw)) return raw;
  if (/[\s\\]/.test(raw)) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!url.hostname || !SAFE_HOST.test(url.hostname) || url.username || url.password) return null;
  return url.href;
}

/** Image and media sources must be absolute http(s) URLs. */
export function parseMediaUrl(value: string): string | null {
  const href = parseSlideLink(value);
  return href && /^https?:/i.test(href) ? href : null;
}

export const slideLinkSchema = z.string().trim().refine((value) => parseSlideLink(value) !== null, {
  message: "Use an absolute http(s), mailto: or tel: link",
});
export const mediaUrlSchema = z.string().trim().refine((value) => parseMediaUrl(value) !== null, {
  message: "Use an absolute http(s) URL",
});

const blockId = z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/);

// ─── Blocks ─────────────────────────────────────────────────────────────────

export const textBlockSchema = z.object({
  id: blockId,
  type: z.literal("text"),
  text: localizedTextSchema,
});

export const bulletsBlockSchema = z.object({
  id: blockId,
  type: z.literal("bullets"),
  items: z.array(localizedTextSchema).min(1).max(12),
});

export const PRICE_PLACEMENTS = ["headline", "inline"] as const;
export const priceBlockSchema = z.object({
  id: blockId,
  type: z.literal("price"),
  amount: localizedTextSchema,
  note: localizedTextSchema.optional(),
  placement: z.enum(PRICE_PLACEMENTS).default("headline"),
});

export const IMAGE_POSITIONS = ["left", "right", "top", "bottom", "background", "full"] as const;
export const IMAGE_FITS = ["cover", "contain"] as const;
export const imageBlockSchema = z.object({
  id: blockId,
  type: z.literal("image"),
  src: mediaUrlSchema,
  alt: localizedTextSchema,
  caption: localizedTextSchema.optional(),
  href: slideLinkSchema.optional(),
  position: z.enum(IMAGE_POSITIONS).default("right"),
  fit: z.enum(IMAGE_FITS).default("cover"),
  /** Focal point for crops, in percent of width and height. */
  focus: z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) }).optional(),
});

export const videoBlockSchema = z.object({
  id: blockId,
  type: z.literal("video"),
  src: mediaUrlSchema,
  position: z.enum(["background", "full"]).default("background"),
});

export const referenceBlockSchema = z.object({
  id: blockId,
  type: z.literal("reference"),
  url: slideLinkSchema,
  title: localizedTextSchema,
  caption: localizedTextSchema.optional(),
  thumbnailUrl: mediaUrlSchema.optional(),
});

export const COMPARISON_MIN_COLUMNS = 2;
export const COMPARISON_MAX_COLUMNS = 4;
export const COMPARISON_MAX_ROWS = 12;
export const comparisonBlockSchema = z.object({
  id: blockId,
  type: z.literal("comparison"),
  columns: z.array(z.object({
    label: localizedTextSchema,
    price: localizedTextSchema.optional(),
  })).min(COMPARISON_MIN_COLUMNS).max(COMPARISON_MAX_COLUMNS),
  rows: z.array(z.object({
    label: localizedTextSchema,
    values: z.array(localizedTextSchema).min(COMPARISON_MIN_COLUMNS).max(COMPARISON_MAX_COLUMNS),
  })).min(1).max(COMPARISON_MAX_ROWS),
  priceRow: z.enum(["bottom", "top", "none"]).default("bottom"),
});

export const statsBlockSchema = z.object({
  id: blockId,
  type: z.literal("stats"),
  items: z.array(z.object({
    value: localizedTextSchema,
    label: localizedTextSchema,
  })).min(1).max(6),
});

export const quoteBlockSchema = z.object({
  id: blockId,
  type: z.literal("quote"),
  text: localizedTextSchema,
  attribution: localizedTextSchema.optional(),
});

export const buttonBlockSchema = z.object({
  id: blockId,
  type: z.literal("button"),
  label: localizedTextSchema,
  href: slideLinkSchema,
});

export const slideBlockSchema = z.discriminatedUnion("type", [
  textBlockSchema,
  bulletsBlockSchema,
  priceBlockSchema,
  imageBlockSchema,
  videoBlockSchema,
  referenceBlockSchema,
  comparisonBlockSchema,
  statsBlockSchema,
  quoteBlockSchema,
  buttonBlockSchema,
]);
export type SlideBlock = z.infer<typeof slideBlockSchema>;
export type SlideBlockType = SlideBlock["type"];
export type SlideBlockInput = z.input<typeof slideBlockSchema>;

// ─── Slides ─────────────────────────────────────────────────────────────────

export const SLIDE_KINDS = [
  "cover",
  "section",
  /** One priced item of an estimate ("Service 1 of 3"). */
  "service",
  /** One of several alternatives the client picks from ("Option 1 of 2"). */
  "option",
  "info",
  "comparison",
  "terms",
  "media",
  "quote",
  "stats",
  "closing",
] as const;
export type SlideKind = (typeof SLIDE_KINDS)[number];

export const slideStyleSchema = z.object({
  align: z.enum(["left", "center"]).optional(),
  /** Hex colour such as #0b0b0f. */
  background: z.string().regex(/^#[0-9a-f]{3,8}$/i).optional(),
  textColor: z.string().regex(/^#[0-9a-f]{3,8}$/i).optional(),
  headingColor: z.string().regex(/^#[0-9a-f]{3,8}$/i).optional(),
});

export const slideSchema = z.object({
  id: blockId,
  kind: z.enum(SLIDE_KINDS),
  /** Small label above the title, such as the estimate section ("Foundation"). */
  kicker: localizedTextSchema.optional(),
  title: localizedTextSchema.optional(),
  subtitle: localizedTextSchema.optional(),
  blocks: z.array(slideBlockSchema).max(12).default([]),
  style: slideStyleSchema.optional(),
  /** Hidden slides stay in the deck but are skipped by viewers. */
  hidden: z.boolean().optional(),
  /** Where the slide came from, for library slides and catalog services. */
  source: z.object({
    librarySlideId: z.string().max(64).optional(),
    catalogServiceId: z.number().int().positive().optional(),
  }).optional(),
  /** Private note for editors; never rendered. */
  note: z.string().max(2000).optional(),
}).superRefine((slide, ctx) => {
  const ids = new Set<string>();
  slide.blocks.forEach((block, index) => {
    if (ids.has(block.id)) {
      ctx.addIssue({ code: "custom", path: ["blocks", index, "id"], message: `Duplicate block id "${block.id}"` });
    }
    ids.add(block.id);
  });
});
export type Slide = z.infer<typeof slideSchema>;
export type SlideInput = z.input<typeof slideSchema>;

export const deckSchema = z.object({
  version: z.literal(DECK_SCHEMA_VERSION),
  slides: z.array(slideSchema).max(60),
}).superRefine((deck, ctx) => {
  const ids = new Set<string>();
  deck.slides.forEach((slide, index) => {
    if (ids.has(slide.id)) {
      ctx.addIssue({ code: "custom", path: ["slides", index, "id"], message: `Duplicate slide id "${slide.id}"` });
    }
    ids.add(slide.id);
  });
});
export type Deck = z.infer<typeof deckSchema>;
export type DeckInput = z.input<typeof deckSchema>;

// ─── Helpers ────────────────────────────────────────────────────────────────

export type DeckLanguage = "en" | "pt";

export function localize(text: LocalizedText | undefined, lang: DeckLanguage): string {
  if (!text) return "";
  return lang === "pt" && text.pt ? text.pt : text.en;
}

export function makeText(en: string, pt?: string): LocalizedText {
  const enTrim = en.trim();
  const ptTrim = pt?.trim();
  return ptTrim ? { en: enTrim, pt: ptTrim } : { en: enTrim };
}

/** Visible slides of one kind in deck order (drives "Option x of y" and "Service x of y"). */
export function slidesOfKind(deck: Deck, kind: SlideKind): Slide[] {
  return deck.slides.filter((slide) => slide.kind === kind && !slide.hidden);
}

export function hasVisibleDeckSlides(deck: Deck): boolean {
  return deck.slides.some((slide) => !slide.hidden);
}
