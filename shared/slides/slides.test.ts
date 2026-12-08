import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { estimateServiceItemSchema, slideBlockSchema as legacySlideSchema, type EstimateServiceItem } from "../schema.js";
import { estimateToDeck, presentationToDeck, ESTIMATE_LIBRARY_IDS } from "./convert.js";
import { parseInline, plainInline } from "./inline.js";
import { deckSchema, parseSlideLink, slidesOfKind, localize, type Deck } from "./schema.js";
import { validateDeck } from "./validate.js";
import * as ops from "./ops.js";

// Synthetic two-option estimate shaped like a real one (no client data).
const services: EstimateServiceItem[] = [
  {
    type: "catalog", sourceId: 15, order: 0, title: "Essential Website", titlePt: "Website essencial",
    subtitle: "Service business structure", subtitlePt: "Estrutura para empresas de serviços",
    section: "Foundation", sectionPt: "Base",
    description: "Everything this type of business needs on a website.", descriptionPt: "Tudo o que esse tipo de negócio precisa no site.",
    price: "$600", pricePt: "US$ 600",
    features: ["Your logo and colors.", "Mobile layouts."], featuresPt: ["Seu logo e cores.", "Layout para celular."],
    reference: { url: "https://painters-site.test/", title: "Example Painters", caption: "Example site", captionPt: "Site de exemplo", thumbnailUrl: "https://cdn.painters-site.test/a.webp" },
  },
  {
    type: "catalog", sourceId: 15, order: 1, title: "Custom Website", titlePt: "Website personalizado",
    description: "Designed from scratch.", descriptionPt: "Criado do zero.", price: "From $1,000", pricePt: "A partir de US$ 1.000", features: [],
  },
  {
    type: "custom", order: 2, title: "How it works", titlePt: "Como funciona", description: "A few things to know.",
    price: "50% to start | 50% on delivery", features: ["Payment in two parts.", "Hosting is monthly."],
  },
  {
    type: "custom", order: 3, title: "Side by side", titlePt: "Lado a lado", description: "Choose one project.", price: "",
    features: [],
    comparison: {
      columns: [{ label: "Essential", price: "$600", pricePt: "US$ 600" }, { label: "Custom", price: "From $1,000" }],
      rows: [{ label: "Layout", labelPt: "Layout", values: ["Ours", "Yours"], valuesPt: ["Nosso", "Seu"] }],
    },
  },
].map((item) => estimateServiceItemSchema.parse(item));

test("deck schema publishes JSON Schema for MCP clients", () => {
  assert.doesNotThrow(() => z.toJSONSchema(deckSchema, { io: "input", target: "draft-7" }));
});

test("links allow only http(s), mailto and tel", () => {
  for (const bad of ["javascript:alert(1)", "data:text/html,x", "//example.com", "https://a:b@example.com", "ftp://example.com", "https://exa mple.com"]) {
    assert.equal(parseSlideLink(bad), null, bad);
  }
  assert.equal(parseSlideLink("https://example.com/a"), "https://example.com/a");
  assert.equal(parseSlideLink("mailto:hello@example.com"), "mailto:hello@example.com");
  assert.equal(parseSlideLink("tel:+1 (555) 123-4567"), "tel:+1 (555) 123-4567");
});

test("inline markdown: bold, italic, links, bare URLs and rejected links", () => {
  const tokens = parseInline("Pay **50%** now, *rest* later. See [our site](https://example.com) or https://example.org/x. Bad [x](javascript:alert(1))");
  assert.deepEqual(tokens.map((t) => t.type), ["text", "bold", "text", "italic", "text", "link", "text", "link", "text", "invalid-link", "text"]);
  assert.equal(tokens[7].type === "link" && tokens[7].href, "https://example.org/x");
  assert.equal(plainInline("**Bold** [label](https://example.com)"), "Bold label");
});

test("estimate converts to cover, about, services and closing with the legacy kinds", () => {
  const deck = estimateToDeck({ clientName: "Client", companyName: "Acme Electric", contactName: "Jordan", services });
  assert.doesNotThrow(() => deckSchema.parse(deck));
  assert.deepEqual(deck.slides.map((s) => s.kind), ["cover", "info", "option", "option", "info", "comparison", "closing"]);
  assert.deepEqual(deck.slides[0].title, { en: "Acme Electric" });
  assert.deepEqual(deck.slides[0].subtitle, { en: "Jordan" });
  assert.equal(deck.slides[1].source?.librarySlideId, ESTIMATE_LIBRARY_IDS.about);

  const essential = deck.slides[2];
  assert.deepEqual(essential.kicker, { en: "Foundation", pt: "Base" });
  assert.equal(essential.source?.catalogServiceId, 15);
  assert.deepEqual(essential.blocks.map((b) => b.type), ["text", "price", "bullets", "reference"]);
  const bullets = essential.blocks.find((b) => b.type === "bullets");
  assert.deepEqual(bullets?.type === "bullets" && bullets.items[1], { en: "Mobile layouts.", pt: "Layout para celular." });

  // The explainer keeps its old price text only as an editor note.
  const howItWorks = deck.slides[4];
  assert.equal(howItWorks.blocks.some((b) => b.type === "price"), false);
  assert.match(howItWorks.note ?? "", /50% to start/);

  const table = deck.slides[5].blocks.find((b) => b.type === "comparison");
  assert.ok(table && table.type === "comparison");
  assert.deepEqual(table.columns[0].price, { en: "$600", pt: "US$ 600" });
  assert.deepEqual(table.rows[0].values[1], { en: "Yours", pt: "Seu" });
  assert.equal(slidesOfKind(deck, "option").length, 2);
  assert.equal(localize(deck.slides[2].title, "pt"), "Website essencial");
  assert.equal(localize(deck.slides[4].kicker ?? deck.slides[4].title, "pt"), "Como funciona");
});

test("estimate without a comparison makes every item a priced service slide", () => {
  const deck = estimateToDeck({ clientName: "Solo", services: services.slice(0, 2) });
  assert.deepEqual(deck.slides.map((s) => s.kind), ["cover", "info", "service", "service", "closing"]);
  assert.deepEqual(deck.slides[0].title, { en: "Solo" });
  assert.equal(deck.slides[0].subtitle, undefined);
});

test("every legacy presentation layout converts to a valid deck", () => {
  const layouts = legacySlideSchema.shape.layout.options;
  const legacy = layouts.map((layout) => legacySlideSchema.parse({
    layout,
    heading: `Heading ${layout}`,
    headingPt: `Título ${layout}`,
    body: "Body text",
    bullets: layout === "bullets" ? ["One", "Two"] : undefined,
    stats: layout === "stats" ? [{ label: "Clients", value: "120", labelPt: "Clientes" }] : undefined,
    attribution: layout === "quote" ? "A customer" : undefined,
    style: layout.includes("image") || layout === "full-bleed-image"
      ? { bgImageUrl: "https://cdn.example.com/photo.jpg", alignment: "center", bgColor: "#101014", headingColor: "white" }
      : undefined,
  }));
  const deck = presentationToDeck(legacy);
  assert.doesNotThrow(() => deckSchema.parse(deck));
  assert.equal(deck.slides.length, layouts.length);

  const byLayout = Object.fromEntries(layouts.map((layout, i) => [layout, deck.slides[i]]));
  assert.equal(byLayout.cover.kind, "cover");
  assert.deepEqual(byLayout.cover.subtitle, { en: "Body text" });
  const left = byLayout["image-left"].blocks.find((b) => b.type === "image");
  assert.equal(left?.type === "image" && left.position, "left");
  const full = byLayout["full-bleed-image"].blocks.find((b) => b.type === "image");
  assert.equal(full?.type === "image" && full.position, "full");
  const quote = byLayout.quote.blocks.find((b) => b.type === "quote");
  assert.deepEqual(quote?.type === "quote" && quote.attribution, { en: "A customer" });
  const stats = byLayout.stats.blocks.find((b) => b.type === "stats");
  assert.deepEqual(stats?.type === "stats" && stats.items[0].label, { en: "Clients", pt: "Clientes" });
  // Non-hex colours are kept as notes, hex colours as style.
  assert.equal(byLayout["image-right"].style?.background, "#101014");
  assert.match(byLayout["image-right"].note ?? "", /headingColor: white/);
});

test("a converted estimate passes validation without errors", () => {
  const result = validateDeck(estimateToDeck({ clientName: "Client", companyName: "Acme Electric", services }));
  assert.equal(result.errors, 0, JSON.stringify(result.issues.filter((i) => i.severity === "error")));
});

function deckWith(slide: Deck["slides"][number]): Deck {
  return { version: 1, slides: [slide] };
}

test("validation flags copy rules: em-dash, banned words, missing PT", () => {
  const result = validateDeck(deckWith({
    id: "s1", kind: "info", title: { en: "Our website template — fast" },
    blocks: [{ id: "b1", type: "text", text: { en: "A one-time payment for a proven layout." } }],
  }));
  const codes = result.issues.map((i) => i.code);
  assert.ok(codes.includes("em_dash"));
  assert.equal(codes.filter((c) => c === "banned_word").length, 3);
  assert.ok(codes.includes("missing_pt"));
  assert.equal(result.ok, false);
});

test("validation flags structure rules: prices, repetition, comparison shape, option count", () => {
  const priceTwice = validateDeck(deckWith({
    id: "s1", kind: "option", title: { en: "A", pt: "A" },
    blocks: [
      { id: "p1", type: "price", amount: { en: "$1" }, placement: "headline" },
      { id: "p2", type: "price", amount: { en: "$2" }, placement: "headline" },
    ],
  }), { requirePt: false });
  assert.ok(priceTwice.issues.some((i) => i.code === "extra_price"));

  const repeated = validateDeck(deckWith({
    id: "s1", kind: "info", title: { en: "Website" },
    blocks: [
      { id: "t", type: "text", text: { en: "Your logo, colors and photos on every page of the site." } },
      { id: "b", type: "bullets", items: [{ en: "We put your logo, colors and photos everywhere." }] },
    ],
  }), { requirePt: false });
  assert.ok(repeated.issues.some((i) => i.code === "repeated_text"));

  const comparison = validateDeck({
    version: 1,
    slides: [
      { id: "o1", kind: "option", title: { en: "A" }, blocks: [{ id: "p", type: "price", amount: { en: "$1" } }] },
      {
        id: "c", kind: "comparison", title: { en: "Compare" },
        blocks: [{
          id: "t", type: "comparison",
          columns: [{ label: { en: "A" } }, { label: { en: "B" } }, { label: { en: "C" } }],
          rows: [{ label: { en: "Pages" }, values: [{ en: "1" }, { en: "2" }] }],
        }],
      },
    ],
  }, { requirePt: false });
  const codes = comparison.issues.map((i) => i.code);
  assert.ok(codes.includes("comparison_shape"));
  assert.ok(codes.includes("option_count"));
});

test("validation reports schema errors with paths instead of throwing", () => {
  const result = validateDeck({ version: 1, slides: [{ id: "x", kind: "info", blocks: [{ id: "i", type: "image", src: "javascript:alert(1)", alt: { en: "x" } }] }] });
  assert.equal(result.ok, false);
  assert.equal(result.issues[0].code, "schema");
  assert.match(result.issues[0].path ?? "", /slides\.0\.blocks\.0\.src/);
});

test("duplicate slide and block ids are rejected", () => {
  assert.equal(deckSchema.safeParse({ version: 1, slides: [{ id: "a", kind: "info", blocks: [] }, { id: "a", kind: "info", blocks: [] }] }).success, false);
  assert.equal(deckSchema.safeParse({ version: 1, slides: [{ id: "a", kind: "info", blocks: [{ id: "b", type: "text", text: { en: "x" } }, { id: "b", type: "text", text: { en: "y" } }] }] }).success, false);
});

test("granular ops add, patch, move, duplicate and remove without mutating the input", () => {
  const start: Deck = {
    version: 1,
    slides: [
      { id: "cover", kind: "cover", title: { en: "Acme" }, blocks: [] },
      {
        id: "info", kind: "info", title: { en: "How it works" }, subtitle: { en: "Steps" },
        blocks: [
          { id: "t1", type: "text", text: { en: "First" } },
          { id: "t2", type: "text", text: { en: "Second" } },
        ],
      },
    ],
  };
  const frozen = JSON.stringify(start);

  const added = ops.addSlide(start, { kind: "closing", title: { en: "Thanks" } }, 1);
  assert.deepEqual(added.slides.map((s) => s.id), ["cover", "closing", "info"]);

  const patched = ops.updateSlide(added, "info", { subtitle: null, title: { en: "Steps", pt: "Etapas" } });
  assert.equal(patched.slides[2].subtitle, undefined);
  assert.deepEqual(patched.slides[2].title, { en: "Steps", pt: "Etapas" });
  assert.throws(() => ops.updateSlide(added, "info", { id: "x" } as never), ops.DeckOpError);

  const moved = ops.moveBlock(patched, "info", "t2", 0);
  assert.deepEqual(moved.slides[2].blocks.map((b) => b.id), ["t2", "t1"]);
  assert.throws(() => ops.updateBlock(moved, "info", "t1", { type: "bullets" }), ops.DeckOpError);

  const copied = ops.duplicateSlide(moved, "info");
  const copy = copied.slides[3];
  assert.equal(copy.id, "info-copy");
  assert.equal(new Set(copy.blocks.map((b) => b.id)).size, 2);
  assert.ok(copy.blocks.every((b) => !["t1", "t2"].includes(b.id)));
  assert.doesNotThrow(() => deckSchema.parse(copied));

  const removed = ops.removeBlock(ops.removeSlide(copied, "closing"), "info", "t1");
  assert.deepEqual(removed.slides.map((s) => s.id), ["cover", "info", "info-copy"]);
  assert.deepEqual(removed.slides[1].blocks.map((b) => b.id), ["t2"]);
  assert.throws(() => ops.addBlock(removed, "info", { type: "image", src: "javascript:alert(1)", alt: { en: "x" } }));
  assert.equal(JSON.stringify(start), frozen);
});

test("placeholder links block a deck until they are replaced", () => {
  const result = validateDeck(deckWith({
    id: "m", kind: "media", title: { en: "Work", pt: "Trabalho" },
    blocks: [{ id: "i", type: "image", src: "https://placehold.co/1200x800?text=Image", alt: { en: "Photo", pt: "Foto" } }],
  }));
  assert.ok(result.issues.some((i) => i.code === "invalid_link" && i.path === "slides.0.blocks.0.src"));
  assert.equal(result.ok, false);
});
