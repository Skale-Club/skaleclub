import { parseInline, plainInline } from "./inline.js";
import {
  deckSchema,
  slidesOfKind,
  type Deck,
  type DeckLanguage,
  type LocalizedText,
  type Slide,
  type SlideKind,
} from "./schema.js";

/**
 * Content checks an agent or editor runs before publishing a deck. Schema
 * errors come first (the deck cannot be saved); the rest are copy and layout
 * rules from the estimate playbook. Length budgets approximate what fits one
 * laptop screen; the renderer still scrolls on phones.
 */

export type DeckIssueSeverity = "error" | "warning";

export interface DeckIssue {
  severity: DeckIssueSeverity;
  code:
    | "schema"
    | "em_dash"
    | "banned_word"
    | "missing_pt"
    | "too_long"
    | "too_many_items"
    | "slide_too_dense"
    | "missing_price"
    | "extra_price"
    | "price_on_info"
    | "comparison_shape"
    | "missing_comparison"
    | "option_count"
    | "invalid_link"
    | "repeated_text"
    | "empty_slide";
  message: string;
  slideId?: string;
  slideIndex?: number;
  /** JSON path inside the deck, such as slides.3.blocks.1.items.0.pt */
  path?: string;
}

export interface DeckValidation {
  ok: boolean;
  errors: number;
  warnings: number;
  issues: DeckIssue[];
}

/** Words the owner never wants in client copy (2026-12-07). Matched case-insensitively. */
export const BANNED_PHRASES: readonly { pattern: RegExp; label: string }[] = [
  { pattern: /\btemplates?\b/i, label: "template" },
  { pattern: /\bpre-?built\b/i, label: "pre-built" },
  { pattern: /\bpr[ée]-?pront[oa]s?\b/i, label: "pré-pronto" },
  { pattern: /\bone-time\b/i, label: "one-time" },
  { pattern: /\bpagamento [úu]nico\b/i, label: "pagamento único" },
  { pattern: /\bproven\b/i, label: "proven" },
  { pattern: /\bcomprovad[oa]s?\b/i, label: "comprovada" },
];

export const TEXT_BUDGETS = {
  title: 60,
  kicker: 40,
  subtitle: 90,
  text: 320,
  bullet: 180,
  comparisonCell: 70,
} as const;

export const MAX_BULLETS = 6;

/** Approximate visible characters that fit one laptop screen, per slide kind. */
export const SLIDE_BUDGETS: Record<SlideKind, number> = {
  cover: 200,
  section: 260,
  service: 750,
  option: 750,
  info: 900,
  comparison: 1100,
  terms: 1000,
  media: 600,
  quote: 400,
  stats: 500,
  closing: 260,
};

interface TextField {
  path: string;
  text: LocalizedText;
  budget?: number;
  /** Proper names (client, brand, website titles) need no translation. */
  nameLike?: boolean;
}

function slideTextFields(slide: Slide, base: string): TextField[] {
  const fields: TextField[] = [];
  const nameLikeTitle = slide.kind === "cover";
  if (slide.kicker) fields.push({ path: `${base}.kicker`, text: slide.kicker, budget: TEXT_BUDGETS.kicker });
  if (slide.title) fields.push({ path: `${base}.title`, text: slide.title, budget: TEXT_BUDGETS.title, nameLike: nameLikeTitle });
  if (slide.subtitle) fields.push({ path: `${base}.subtitle`, text: slide.subtitle, budget: TEXT_BUDGETS.subtitle, nameLike: nameLikeTitle });

  slide.blocks.forEach((block, b) => {
    const at = `${base}.blocks.${b}`;
    switch (block.type) {
      case "text":
        fields.push({ path: `${at}.text`, text: block.text, budget: TEXT_BUDGETS.text });
        break;
      case "bullets":
        block.items.forEach((item, i) => fields.push({ path: `${at}.items.${i}`, text: item, budget: TEXT_BUDGETS.bullet }));
        break;
      case "price":
        fields.push({ path: `${at}.amount`, text: block.amount, nameLike: true });
        if (block.note) fields.push({ path: `${at}.note`, text: block.note, budget: TEXT_BUDGETS.subtitle });
        break;
      case "image":
        fields.push({ path: `${at}.alt`, text: block.alt });
        if (block.caption) fields.push({ path: `${at}.caption`, text: block.caption, budget: TEXT_BUDGETS.subtitle });
        break;
      case "reference":
        fields.push({ path: `${at}.title`, text: block.title, nameLike: true });
        if (block.caption) fields.push({ path: `${at}.caption`, text: block.caption, budget: TEXT_BUDGETS.subtitle });
        break;
      case "comparison":
        block.columns.forEach((column, c) => {
          fields.push({ path: `${at}.columns.${c}.label`, text: column.label, budget: TEXT_BUDGETS.comparisonCell });
          if (column.price) fields.push({ path: `${at}.columns.${c}.price`, text: column.price, nameLike: true });
        });
        block.rows.forEach((row, r) => {
          fields.push({ path: `${at}.rows.${r}.label`, text: row.label, budget: TEXT_BUDGETS.comparisonCell });
          row.values.forEach((value, v) => fields.push({ path: `${at}.rows.${r}.values.${v}`, text: value, budget: TEXT_BUDGETS.comparisonCell }));
        });
        break;
      case "stats":
        block.items.forEach((item, i) => {
          fields.push({ path: `${at}.items.${i}.value`, text: item.value, nameLike: true });
          fields.push({ path: `${at}.items.${i}.label`, text: item.label, budget: TEXT_BUDGETS.comparisonCell });
        });
        break;
      case "quote":
        fields.push({ path: `${at}.text`, text: block.text, budget: TEXT_BUDGETS.text });
        if (block.attribution) fields.push({ path: `${at}.attribution`, text: block.attribution, nameLike: true });
        break;
      case "button":
        fields.push({ path: `${at}.label`, text: block.label, budget: TEXT_BUDGETS.kicker });
        break;
      case "video":
        break;
    }
  });
  return fields;
}

const WORDS = /[\p{L}\p{N}$%]+/gu;

function words(text: string): string[] {
  return (plainInline(text).toLowerCase().match(WORDS) ?? []);
}

/** True when two texts share a run of `size` consecutive words. */
function sharesRun(a: string, b: string, size: number): boolean {
  const wa = words(a);
  const wb = words(b);
  if (wa.length < size || wb.length < size) return false;
  const runs = new Set<string>();
  for (let i = 0; i + size <= wa.length; i += 1) runs.add(wa.slice(i, i + size).join(" "));
  for (let i = 0; i + size <= wb.length; i += 1) if (runs.has(wb.slice(i, i + size).join(" "))) return true;
  return false;
}

const PLACEHOLDER_HOSTS = /(^|\.)(example\.(com|org|net)|placehold\.co|placeholder\.com|via\.placeholder\.com)$/i;

/** True for example.com-style and placeholder-image URLs. */
export function isPlaceholderUrl(url: string): boolean {
  try {
    return PLACEHOLDER_HOSTS.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

export function validateDeck(input: unknown, options: { requirePt?: boolean } = {}): DeckValidation {
  const requirePt = options.requirePt ?? true;
  const parsed = deckSchema.safeParse(input);
  if (!parsed.success) {
    const issues: DeckIssue[] = parsed.error.issues.map((issue) => ({
      severity: "error",
      code: "schema",
      message: issue.message,
      path: issue.path.join("."),
    }));
    return { ok: false, errors: issues.length, warnings: 0, issues };
  }
  const deck: Deck = parsed.data;
  const issues: DeckIssue[] = [];

  deck.slides.forEach((slide, s) => {
    const base = `slides.${s}`;
    const at = (issue: Omit<DeckIssue, "slideId" | "slideIndex">) => issues.push({ ...issue, slideId: slide.id, slideIndex: s });
    const fields = slideTextFields(slide, base);

    // Placeholder URLs (new blocks in the editor start with them) must be replaced.
    slide.blocks.forEach((block, b) => {
      const urls: [string, string | undefined][] =
        block.type === "image" ? [["src", block.src], ["href", block.href]]
        : block.type === "video" ? [["src", block.src]]
        : block.type === "reference" ? [["url", block.url], ["thumbnailUrl", block.thumbnailUrl]]
        : block.type === "button" ? [["href", block.href]]
        : [];
      for (const [key, url] of urls) {
        if (url && isPlaceholderUrl(url)) {
          at({ severity: "error", code: "invalid_link", message: `Placeholder link still in place: ${url}`, path: `${base}.blocks.${b}.${key}` });
        }
      }
    });

    // Copy rules on every language.
    for (const field of fields) {
      for (const lang of ["en", "pt"] as const) {
        const value = field.text[lang];
        if (!value) continue;
        const path = `${field.path}.${lang}`;
        if (value.includes("—")) at({ severity: "error", code: "em_dash", message: "Em-dash in client copy; use a pipe (|) or a comma", path });
        for (const banned of BANNED_PHRASES) {
          if (banned.pattern.test(value)) at({ severity: "error", code: "banned_word", message: `"${banned.label}" is not allowed in client copy`, path });
        }
        if (field.budget && plainInline(value).length > field.budget) {
          at({ severity: "warning", code: "too_long", message: `${plainInline(value).length} characters; keep it under ${field.budget}`, path });
        }
        for (const token of parseInline(value)) {
          if (token.type === "invalid-link") at({ severity: "error", code: "invalid_link", message: `Link not allowed: ${token.href}`, path });
        }
      }
      if (requirePt && !field.text.pt && !field.nameLike && words(field.text.en).length >= 3) {
        at({ severity: "warning", code: "missing_pt", message: "No Portuguese text; the English will show", path: `${field.path}.pt` });
      }
    }

    // Density: everything visible on the slide, per language.
    for (const lang of ["en", "pt"] as DeckLanguage[]) {
      const total = fields.reduce((sum, field) => sum + plainInline(field.text[lang] ?? field.text.en).length, 0);
      const budget = SLIDE_BUDGETS[slide.kind];
      if (total > budget) {
        at({ severity: "warning", code: "slide_too_dense", message: `${total} visible characters in ${lang.toUpperCase()}; this kind fits about ${budget} on a laptop screen`, path: base });
      }
    }

    // Structure rules.
    const bullets = slide.blocks.filter((block) => block.type === "bullets");
    for (const block of bullets) {
      if (block.type === "bullets" && block.items.length > MAX_BULLETS) {
        at({ severity: "warning", code: "too_many_items", message: `${block.items.length} bullets; keep ${MAX_BULLETS} or fewer`, path: `${base}.blocks.${slide.blocks.indexOf(block)}` });
      }
    }

    const headlinePrices = slide.blocks.filter((block) => block.type === "price" && block.placement === "headline");
    if ((slide.kind === "option" || slide.kind === "service") && !slide.blocks.some((block) => block.type === "price")) {
      at({ severity: "warning", code: "missing_price", message: `This ${slide.kind} slide has no price`, path: base });
    }
    if (headlinePrices.length > 1) at({ severity: "error", code: "extra_price", message: "Only one headline price per slide", path: base });
    if (headlinePrices.length > 0 && slide.kind !== "option" && slide.kind !== "service") {
      at({ severity: "warning", code: "price_on_info", message: `A headline price on a ${slide.kind} slide reads as a separate offer; use an inline price or a bullet`, path: base });
    }

    slide.blocks.forEach((block, b) => {
      if (block.type !== "comparison") return;
      block.rows.forEach((row, r) => {
        if (row.values.length !== block.columns.length) {
          at({ severity: "error", code: "comparison_shape", message: `Row has ${row.values.length} values for ${block.columns.length} columns`, path: `${base}.blocks.${b}.rows.${r}` });
        }
      });
    });
    if (slide.kind === "comparison" && !slide.blocks.some((block) => block.type === "comparison")) {
      at({ severity: "error", code: "missing_comparison", message: "Comparison slide without a comparison table", path: base });
    }

    if (!slide.title && slide.blocks.length === 0) at({ severity: "warning", code: "empty_slide", message: "Slide has no title and no content", path: base });

    // Repetition inside one slide (description vs bullets, subtitle vs text...).
    const prose = fields.filter((field) => !field.nameLike && words(field.text.en).length >= 5);
    for (let i = 0; i < prose.length; i += 1) {
      for (let j = i + 1; j < prose.length; j += 1) {
        for (const lang of ["en", "pt"] as const) {
          const a = prose[i].text[lang];
          const b = prose[j].text[lang];
          if (a && b && sharesRun(a, b, 4)) {
            at({ severity: "warning", code: "repeated_text", message: `Repeats wording from ${prose[i].path}`, path: `${prose[j].path}.${lang}` });
            break;
          }
        }
      }
    }
  });

  // Deck-level: option slides should match the comparison columns.
  const optionSlideList = slidesOfKind(deck, "option");
  const comparisonSlide = deck.slides.find((slide) => slide.kind === "comparison" && !slide.hidden);
  const table = comparisonSlide?.blocks.find((block) => block.type === "comparison");
  if (table && table.type === "comparison" && optionSlideList.length > 0 && optionSlideList.length !== table.columns.length) {
    issues.push({
      severity: "warning",
      code: "option_count",
      message: `${optionSlideList.length} option slides but the comparison has ${table.columns.length} columns`,
      slideId: comparisonSlide?.id,
      slideIndex: comparisonSlide ? deck.slides.indexOf(comparisonSlide) : undefined,
    });
  }

  const errors = issues.filter((issue) => issue.severity === "error").length;
  return { ok: errors === 0, errors, warnings: issues.length - errors, issues };
}
