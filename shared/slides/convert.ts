import type { EstimateServiceItem } from "../schema/estimates.js";
import type { SlideBlock as LegacyPresentationSlide } from "../schema/presentations.js";
import {
  DECK_SCHEMA_VERSION,
  parseMediaUrl,
  parseSlideLink,
  type Deck,
  type LocalizedText,
  type Slide,
  type SlideBlock,
} from "./schema.js";

/**
 * Converters from the legacy estimate and presentation shapes to the shared
 * deck. They never mutate their input and never drop client-facing content:
 * anything the new model has no place for is kept in the slide's private
 * `note`, so an editor can see it.
 */

// ─── Text helpers ───────────────────────────────────────────────────────────

/** Builds a bilingual text, or undefined when both sides are empty. */
export function optionalText(en: string | null | undefined, pt?: string | null): LocalizedText | undefined {
  const enTrim = (en ?? "").trim();
  const ptTrim = (pt ?? "").trim();
  if (!enTrim && !ptTrim) return undefined;
  if (!enTrim) return { en: ptTrim };
  return ptTrim && ptTrim !== enTrim ? { en: enTrim, pt: ptTrim } : { en: enTrim };
}

function pairList(en: readonly string[] | undefined, pt: readonly string[] | undefined): LocalizedText[] {
  const out: LocalizedText[] = [];
  const length = Math.max(en?.length ?? 0, pt?.length ?? 0);
  for (let i = 0; i < length; i += 1) {
    const text = optionalText(en?.[i], pt?.[i]);
    if (text) out.push(text);
  }
  return out;
}

function appendNote(slide: Slide, line: string): void {
  slide.note = slide.note ? `${slide.note}\n${line}` : line;
}

// ─── Estimates ──────────────────────────────────────────────────────────────

/** Fixed copy the legacy estimate viewer renders around the services. */
export const ESTIMATE_SYSTEM_COPY = {
  proposalFor: { en: "Proposal for", pt: "Proposta para" },
  about: { en: "About Skale Club", pt: "Sobre a Skale Club" },
  tagline: { en: "We help businesses grow smarter.", pt: "Ajudamos empresas a crescerem de forma mais inteligente." },
  aboutBody: {
    en: "Skale Club is a company that helps businesses automate growth, close more deals, and deliver standout client experiences.",
    pt: "A Skale Club é uma agência de marketing digital e vendas que ajuda empresas a automatizar o crescimento, fechar mais negócios e oferecer experiências excepcionais aos clientes.",
  },
  closing: { en: "Let's grow your business.", pt: "Vamos fazer seu negócio crescer." },
  closingBody: { en: "Ready when you are.", pt: "Quando você estiver pronto, nós estamos." },
} as const satisfies Record<string, LocalizedText>;

export const ESTIMATE_LIBRARY_IDS = {
  cover: "estimate-cover",
  about: "skale-about",
  closing: "estimate-closing",
} as const;

export interface LegacyEstimateInput {
  clientName: string;
  companyName?: string | null;
  contactName?: string | null;
  services: readonly EstimateServiceItem[];
}

export function estimateCoverSlide(input: Pick<LegacyEstimateInput, "clientName" | "companyName" | "contactName">): Slide {
  const company = input.companyName?.trim();
  const contact = input.contactName?.trim();
  const headline = company || contact || input.clientName.trim() || "Client";
  const subtitle = company && contact ? contact : undefined;
  return {
    id: "cover",
    kind: "cover",
    kicker: { ...ESTIMATE_SYSTEM_COPY.proposalFor },
    title: { en: headline },
    ...(subtitle ? { subtitle: { en: subtitle } } : {}),
    blocks: [],
    source: { librarySlideId: ESTIMATE_LIBRARY_IDS.cover },
  };
}

export function estimateAboutSlide(): Slide {
  return {
    id: "about",
    kind: "info",
    kicker: { ...ESTIMATE_SYSTEM_COPY.about },
    title: { ...ESTIMATE_SYSTEM_COPY.tagline },
    blocks: [{ id: "about-body", type: "text", text: { ...ESTIMATE_SYSTEM_COPY.aboutBody } }],
    source: { librarySlideId: ESTIMATE_LIBRARY_IDS.about },
  };
}

export function estimateClosingSlide(): Slide {
  return {
    id: "closing",
    kind: "closing",
    title: { ...ESTIMATE_SYSTEM_COPY.closing },
    subtitle: { ...ESTIMATE_SYSTEM_COPY.closingBody },
    blocks: [],
    source: { librarySlideId: ESTIMATE_LIBRARY_IDS.closing },
  };
}

function estimateServiceSlide(service: EstimateServiceItem, id: string, kind: Slide["kind"]): Slide {
  const blocks: SlideBlock[] = [];
  const slide: Slide = { id, kind, blocks };

  const kicker = optionalText(service.section, service.sectionPt);
  const title = optionalText(service.title, service.titlePt);
  const subtitle = optionalText(service.subtitle, service.subtitlePt);
  if (kicker) slide.kicker = kicker;
  if (title) slide.title = title;
  if (subtitle) slide.subtitle = subtitle;

  const description = optionalText(service.description, service.descriptionPt);
  if (description) blocks.push({ id: `${id}-description`, type: "text", text: description });

  const price = optionalText(service.price, service.pricePt);
  if (price) {
    if (kind === "option" || kind === "service") {
      blocks.push({ id: `${id}-price`, type: "price", amount: price, placement: "headline" });
    } else {
      // The legacy viewer hides the price headline on explainer slides; keep the text for editors.
      appendNote(slide, `Legacy price headline (hidden): ${price.en}${price.pt ? ` | ${price.pt}` : ""}`);
    }
  }

  const bullets = pairList(service.features, service.featuresPt);
  if (bullets.length > 0) blocks.push({ id: `${id}-bullets`, type: "bullets", items: bullets.slice(0, 12) });
  if (bullets.length > 12) appendNote(slide, `Bullets beyond 12: ${bullets.slice(12).map((b) => b.en).join(" / ")}`);

  if (service.reference) {
    const ref = service.reference;
    const url = parseSlideLink(ref.url);
    const refTitle = optionalText(ref.title, ref.titlePt);
    if (url && refTitle) {
      const caption = optionalText(ref.caption, ref.captionPt);
      const thumbnailUrl = ref.thumbnailUrl ? parseMediaUrl(ref.thumbnailUrl) : null;
      blocks.push({
        id: `${id}-reference`,
        type: "reference",
        url,
        title: refTitle,
        ...(caption ? { caption } : {}),
        ...(thumbnailUrl ? { thumbnailUrl } : {}),
      });
    } else {
      appendNote(slide, `Reference not converted: ${ref.url}`);
    }
  }

  if (service.type === "custom" && service.comparison) {
    const comparison = service.comparison;
    blocks.push({
      id: `${id}-comparison`,
      type: "comparison",
      columns: comparison.columns.map((column) => ({
        label: optionalText(column.label, column.labelPt) ?? { en: "Option" },
        ...(optionalText(column.price, column.pricePt) ? { price: optionalText(column.price, column.pricePt) } : {}),
      })),
      rows: comparison.rows.map((row) => ({
        label: optionalText(row.label, row.labelPt) ?? { en: "-" },
        values: row.values.map((value, index) => optionalText(value, row.valuesPt?.[index]) ?? { en: "-" }),
      })),
      priceRow: "bottom",
    });
  }

  if (service.type === "catalog") slide.source = { catalogServiceId: service.sourceId };
  return slide;
}

/**
 * Converts a legacy estimate into a deck that renders the same content the
 * legacy viewer shows: cover, About Skale Club, one slide per service, closing.
 *
 * Kind rules mirror the legacy viewer: when a service carries a comparison, the
 * first N non-comparison services (N = comparison columns) are options and any
 * later ones are explainer (`info`) slides without a price headline. Without a
 * comparison every service is a priced `service` slide.
 */
export function estimateToDeck(input: LegacyEstimateInput): Deck {
  const services = [...input.services].sort((a, b) => a.order - b.order);
  const comparisonItem = services.find((s) => s.type === "custom" && s.comparison);
  const optionCount = comparisonItem?.type === "custom" ? comparisonItem.comparison?.columns.length ?? 0 : 0;

  let nonComparisonIndex = 0;
  const serviceSlides = services.map((service, index) => {
    const id = `service-${index + 1}`;
    if (service.type === "custom" && service.comparison) return estimateServiceSlide(service, id, "comparison");
    nonComparisonIndex += 1;
    if (!comparisonItem) return estimateServiceSlide(service, id, "service");
    return estimateServiceSlide(service, id, nonComparisonIndex <= optionCount ? "option" : "info");
  });

  return {
    version: DECK_SCHEMA_VERSION,
    slides: [estimateCoverSlide(input), estimateAboutSlide(), ...serviceSlides, estimateClosingSlide()],
  };
}

// ─── Presentations ──────────────────────────────────────────────────────────

const LEGACY_LAYOUT_KIND: Record<LegacyPresentationSlide["layout"], Slide["kind"]> = {
  cover: "cover",
  "section-break": "section",
  "title-body": "info",
  bullets: "info",
  stats: "stats",
  "two-column": "info",
  "image-focus": "media",
  closing: "closing",
  "image-left": "media",
  "image-right": "media",
  "full-bleed-image": "media",
  quote: "quote",
};

const LEGACY_IMAGE_POSITION: Partial<Record<LegacyPresentationSlide["layout"], "left" | "right" | "full" | "background">> = {
  "image-focus": "left",
  "image-left": "left",
  "image-right": "right",
  "full-bleed-image": "full",
};

const HEX_COLOR = /^#[0-9a-f]{3,8}$/i;

function presentationSlideToSlide(legacy: LegacyPresentationSlide, index: number): Slide {
  const id = `slide-${index + 1}`;
  const kind = LEGACY_LAYOUT_KIND[legacy.layout];
  const blocks: SlideBlock[] = [];
  const slide: Slide = { id, kind, blocks };

  const heading = optionalText(legacy.heading, legacy.headingPt);
  const body = optionalText(legacy.body, legacy.bodyPt);
  const bullets = pairList(legacy.bullets, legacy.bulletsPt);

  if (legacy.layout === "quote") {
    if (heading) blocks.push({ id: `${id}-quote`, type: "quote", text: heading, ...(optionalText(legacy.attribution, legacy.attributionPt) ? { attribution: optionalText(legacy.attribution, legacy.attributionPt) } : {}) });
    if (body) blocks.push({ id: `${id}-body`, type: "text", text: body });
  } else {
    if (heading) slide.title = heading;
    if (body) {
      if (kind === "cover" || kind === "section" || kind === "closing") slide.subtitle = body;
      else blocks.push({ id: `${id}-body`, type: "text", text: body });
    }
    if (legacy.attribution) appendNote(slide, `Legacy attribution: ${legacy.attribution}`);
  }

  if (bullets.length > 0) blocks.push({ id: `${id}-bullets`, type: "bullets", items: bullets.slice(0, 12) });

  if (legacy.stats && legacy.stats.length > 0) {
    const items = legacy.stats
      .map((stat) => ({ value: optionalText(stat.value), label: optionalText(stat.label, stat.labelPt) }))
      .filter((stat): stat is { value: LocalizedText; label: LocalizedText } => Boolean(stat.value && stat.label));
    if (items.length > 0) blocks.push({ id: `${id}-stats`, type: "stats", items: items.slice(0, 6) });
  }

  const style = legacy.style;
  if (style) {
    const imageUrl = style.bgImageUrl ? parseMediaUrl(style.bgImageUrl) : null;
    if (imageUrl) {
      blocks.push({
        id: `${id}-image`,
        type: "image",
        src: imageUrl,
        alt: heading ?? { en: "Slide image", pt: "Imagem do slide" },
        position: LEGACY_IMAGE_POSITION[legacy.layout] ?? "background",
        fit: "cover",
      });
    } else if (style.bgImageUrl) {
      appendNote(slide, `Background image not converted: ${style.bgImageUrl}`);
    }
    const videoUrl = style.bgVideoUrl ? parseMediaUrl(style.bgVideoUrl) : null;
    if (videoUrl) blocks.push({ id: `${id}-video`, type: "video", src: videoUrl, position: "background" });
    else if (style.bgVideoUrl) appendNote(slide, `Background video not converted: ${style.bgVideoUrl}`);

    const nextStyle: NonNullable<Slide["style"]> = {};
    if (style.alignment === "left" || style.alignment === "center") nextStyle.align = style.alignment;
    else if (style.alignment === "right") appendNote(slide, "Legacy alignment: right");
    for (const [from, to] of [["bgColor", "background"], ["textColor", "textColor"], ["headingColor", "headingColor"]] as const) {
      const value = style[from];
      if (!value) continue;
      if (HEX_COLOR.test(value)) nextStyle[to] = value;
      else appendNote(slide, `Legacy ${from}: ${value}`);
    }
    if (Object.keys(nextStyle).length > 0) slide.style = nextStyle;
  }

  if (legacy.layout === "two-column") appendNote(slide, "Converted from the two-column layout");
  return slide;
}

export function presentationToDeck(slides: readonly LegacyPresentationSlide[]): Deck {
  return { version: DECK_SCHEMA_VERSION, slides: slides.map(presentationSlideToSlide) };
}
