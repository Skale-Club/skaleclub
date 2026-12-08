import { deckSchema, slideBlockSchema, slideSchema, type Deck, type Slide, type SlideBlock } from "./schema.js";

/**
 * Pure, granular deck edits shared by the MCP tools and the admin editor.
 * Each returns a new validated deck and never mutates its input. Patches are
 * shallow: a key set to null removes that optional field.
 */

export class DeckOpError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DeckOpError";
  }
}

type Patch<T> = { [K in keyof T]?: T[K] | null };

function clone<T>(value: T): T {
  return structuredClone(value);
}

function applyPatch<T extends object>(target: T, patch: Record<string, unknown>, locked: readonly string[]): T {
  const next: Record<string, unknown> = { ...(target as Record<string, unknown>) };
  for (const [key, value] of Object.entries(patch)) {
    if (locked.includes(key)) throw new DeckOpError(`"${key}" cannot be changed with a patch`);
    if (value === null) delete next[key];
    else if (value !== undefined) next[key] = value;
  }
  return next as T;
}

function slideIndex(deck: Deck, slideId: string): number {
  const index = deck.slides.findIndex((slide) => slide.id === slideId);
  if (index < 0) throw new DeckOpError(`Slide "${slideId}" not found`);
  return index;
}

function blockIndex(slide: Slide, blockId: string): number {
  const index = slide.blocks.findIndex((block) => block.id === blockId);
  if (index < 0) throw new DeckOpError(`Block "${blockId}" not found on slide "${slide.id}"`);
  return index;
}

function clampIndex(index: number | undefined, length: number): number {
  if (index === undefined) return length;
  return Math.min(Math.max(Math.trunc(index), 0), length);
}

function finish(deck: Deck): Deck {
  return deckSchema.parse(deck);
}

/** Generates an id not used by any slide or block in the deck. */
export function freshId(deck: Deck, prefix: string): string {
  const used = new Set<string>();
  for (const slide of deck.slides) {
    used.add(slide.id);
    for (const block of slide.blocks) used.add(block.id);
  }
  const base = prefix.replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "item";
  if (!used.has(base)) return base;
  for (let n = 2; ; n += 1) {
    const candidate = `${base}-${n}`;
    if (!used.has(candidate)) return candidate;
  }
}

export function addSlide(deck: Deck, slide: unknown, atIndex?: number): Deck {
  const next = clone(deck);
  const input = (slide && typeof slide === "object" ? { ...(slide as Record<string, unknown>) } : {}) as Record<string, unknown>;
  if (typeof input.id !== "string" || !input.id) input.id = freshId(next, String(input.kind ?? "slide"));
  const parsed = slideSchema.parse(input);
  next.slides.splice(clampIndex(atIndex, next.slides.length), 0, parsed);
  return finish(next);
}

export function updateSlide(deck: Deck, slideId: string, patch: Patch<Omit<Slide, "id">>): Deck {
  const next = clone(deck);
  const index = slideIndex(next, slideId);
  next.slides[index] = slideSchema.parse(applyPatch(next.slides[index], patch as Record<string, unknown>, ["id"]));
  return finish(next);
}

export function moveSlide(deck: Deck, slideId: string, toIndex: number): Deck {
  const next = clone(deck);
  const index = slideIndex(next, slideId);
  const [slide] = next.slides.splice(index, 1);
  next.slides.splice(clampIndex(toIndex, next.slides.length), 0, slide);
  return finish(next);
}

export function removeSlide(deck: Deck, slideId: string): Deck {
  const next = clone(deck);
  next.slides.splice(slideIndex(next, slideId), 1);
  return finish(next);
}

/** Copies a slide (new slide and block ids) right after the original or at `atIndex`. */
export function duplicateSlide(deck: Deck, slideId: string, atIndex?: number): Deck {
  const next = clone(deck);
  const index = slideIndex(next, slideId);
  const copy = clone(next.slides[index]);
  copy.id = freshId(next, `${slideId}-copy`);
  // Block ids only need to be unique inside their slide, but fresh ones keep
  // MCP references unambiguous across the deck.
  const scratch: Deck = { ...next, slides: [...next.slides, { ...copy, blocks: [] }] };
  copy.blocks = copy.blocks.map((block) => {
    const id = freshId(scratch, `${copy.id}-${block.type}`);
    const renamed = { ...block, id } as SlideBlock;
    scratch.slides[scratch.slides.length - 1].blocks.push(renamed);
    return renamed;
  });
  next.slides.splice(atIndex === undefined ? index + 1 : clampIndex(atIndex, next.slides.length), 0, copy);
  return finish(next);
}

export function addBlock(deck: Deck, slideId: string, block: unknown, atIndex?: number): Deck {
  const next = clone(deck);
  const slide = next.slides[slideIndex(next, slideId)];
  const input = (block && typeof block === "object" ? { ...(block as Record<string, unknown>) } : {}) as Record<string, unknown>;
  if (typeof input.id !== "string" || !input.id) input.id = freshId(next, `${slideId}-${String(input.type ?? "block")}`);
  const parsed = slideBlockSchema.parse(input);
  slide.blocks.splice(clampIndex(atIndex, slide.blocks.length), 0, parsed);
  return finish(next);
}

export function updateBlock(deck: Deck, slideId: string, blockId: string, patch: Record<string, unknown>): Deck {
  const next = clone(deck);
  const slide = next.slides[slideIndex(next, slideId)];
  const index = blockIndex(slide, blockId);
  slide.blocks[index] = slideBlockSchema.parse(applyPatch(slide.blocks[index], patch, ["id", "type"]));
  return finish(next);
}

export function moveBlock(deck: Deck, slideId: string, blockId: string, toIndex: number): Deck {
  const next = clone(deck);
  const slide = next.slides[slideIndex(next, slideId)];
  const [block] = slide.blocks.splice(blockIndex(slide, blockId), 1);
  slide.blocks.splice(clampIndex(toIndex, slide.blocks.length), 0, block);
  return finish(next);
}

export function removeBlock(deck: Deck, slideId: string, blockId: string): Deck {
  const next = clone(deck);
  const slide = next.slides[slideIndex(next, slideId)];
  slide.blocks.splice(blockIndex(slide, blockId), 1);
  return finish(next);
}
