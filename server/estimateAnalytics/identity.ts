import { createHash, randomUUID } from "node:crypto";
import {
  ESTIMATE_ANALYTICS_COPY, ESTIMATE_ANALYTICS_DECK_RENDERER_VERSION, ESTIMATE_ANALYTICS_RENDERER_VERSION,
  type AnalyticsBranding, type AnalyticsSlide, type EstimateAnalyticsSnapshot, type EstimateAnalyticsRendererVersion,
} from "#shared/estimate-analytics.js";
import type { CompanySettings, Estimate, EstimateServiceItem } from "#shared/schema.js";
import { estimateServiceItemSchema } from "#shared/schema/estimates.js";
import type { Deck, Slide } from "#shared/slides/schema.js";

/** A stable hash for JSON data independent of property insertion order. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value).filter(([, item]) => item !== undefined).sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function fingerprint(value: unknown): string {
  return createHash("sha256").update(canonical(value)).digest("hex");
}

function serviceFingerprint(service: EstimateServiceItem): string {
  const parsed = estimateServiceItemSchema.safeParse(service);
  const { trackingId: _trackingId, order: _order, ...fields } = parsed.success ? parsed.data : service;
  return fingerprint(fields);
}

function stableUuid(value: unknown): string {
  const hex = fingerprint(value);
  const variant = ((Number.parseInt(hex[16], 16) & 3) | 8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-8${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** Read-time adapter. Legacy estimates remain unchanged until an ordinary edit. */
export function servicesWithTrackingIds(estimateId: number, services: EstimateServiceItem[]): EstimateServiceItem[] {
  const reserved = new Set(services.flatMap((service) => service.trackingId ? [service.trackingId.toLowerCase()] : []));
  const used = new Set<string>();
  const ordinals = new Map<string, number>();
  return services.map((service) => {
    const hash = serviceFingerprint(service);
    let occurrence = ordinals.get(hash) ?? 0;
    let trackingId = service.trackingId?.toLowerCase();
    if (!trackingId || used.has(trackingId)) {
      do {
        trackingId = stableUuid(["skale-estimate-service", estimateId, hash, occurrence++]);
      } while (used.has(trackingId) || reserved.has(trackingId));
    } else {
      occurrence++;
    }
    used.add(trackingId);
    ordinals.set(hash, occurrence);
    return { ...service, trackingId };
  });
}

export class InvalidServiceTrackingIdError extends Error {
  constructor() { super("Service tracking IDs must be unique and belong to this estimate"); }
}

/** Incoming services may keep a known ID or be reconciled by a unique exact match. */
export function reconcileServiceTrackingIds(previous: EstimateServiceItem[], incoming: EstimateServiceItem[]): EstimateServiceItem[] {
  const known = new Set(previous.map((service) => service.trackingId?.toLowerCase()));
  const claimed = new Set<string>();
  const counts = new Map<string, number>();
  const exactPrevious = new Map<string, string | null>();
  for (const service of previous) {
    const hash = serviceFingerprint(service);
    exactPrevious.set(hash, exactPrevious.has(hash) ? null : (service.trackingId?.toLowerCase() ?? null));
  }
  for (const service of incoming) {
    const trackingId = service.trackingId?.toLowerCase();
    if (trackingId) {
      if (!known.has(trackingId) || claimed.has(trackingId)) throw new InvalidServiceTrackingIdError();
      claimed.add(trackingId);
    } else {
      const hash = serviceFingerprint(service);
      counts.set(hash, (counts.get(hash) ?? 0) + 1);
    }
  }
  return incoming.map((service) => {
    if (service.trackingId) return { ...service, trackingId: service.trackingId.toLowerCase() };
    const hash = serviceFingerprint(service);
    const matchingId = counts.get(hash) === 1 ? exactPrevious.get(hash) : null;
    const trackingId = matchingId && !claimed.has(matchingId) ? matchingId : randomUUID();
    claimed.add(trackingId);
    return { ...service, trackingId };
  });
}

export function createServiceTrackingIds(services: EstimateServiceItem[]): EstimateServiceItem[] {
  return services.map((service) => ({ ...service, trackingId: randomUUID() }));
}

export function analyticsBranding(settings: Pick<CompanySettings, keyof AnalyticsBranding> | null | undefined): AnalyticsBranding {
  return {
    companyName: settings?.companyName ?? null,
    logoAvatarFull: settings?.logoAvatarFull ?? null,
    logoDark: settings?.logoDark ?? null,
    logoMain: settings?.logoMain ?? null,
    logoAvatarMark: settings?.logoAvatarMark ?? null,
    logoIcon: settings?.logoIcon ?? null,
  };
}

/** The public renderer does not use hidden slides, editor notes or source metadata. */
export function publicEstimateDeck(deck: Deck): Deck {
  return {
    version: deck.version,
    slides: deck.slides.filter((slide) => !slide.hidden)
      .map(({ hidden: _hidden, note: _note, source: _source, ...slide }) => slide),
  };
}

function analyticsDeckSlideKind(slide: Slide): AnalyticsSlide["kind"] {
  switch (slide.kind) {
    case "cover": case "comparison": case "closing":
      return slide.kind;
    case "info":
      return slide.id === "about" ? "about" : "service";
    default:
      return "service";
  }
}

export function createEstimateRevision(estimate: Estimate, branding: AnalyticsBranding, publishedDeck?: Deck): {
  rendererVersion: EstimateAnalyticsRendererVersion;
  snapshot: EstimateAnalyticsSnapshot;
  slides: AnalyticsSlide[];
  contentHash: string;
} {
  const { id, slug, clientName, companyName, contactName } = estimate;
  if (publishedDeck) {
    const rendererVersion = ESTIMATE_ANALYTICS_DECK_RENDERER_VERSION;
    const deck = publicEstimateDeck(publishedDeck);
    const snapshot: EstimateAnalyticsSnapshot = {
      estimate: { id, slug, clientName, companyName, contactName, services: [], renderer: "slides", deck },
      branding,
      copy: ESTIMATE_ANALYTICS_COPY,
    };
    const slides = deck.slides.map((slide, index): AnalyticsSlide => {
      const title = slide.title ?? slide.kicker ?? { en: `Slide ${index + 1}` };
      return {
        key: `deck:${stableUuid(["skale-estimate-deck-slide", id, slide.id])}`,
        index, kind: analyticsDeckSlideKind(slide), title: title.en, titlePt: title.pt ?? title.en,
      };
    });
    return { rendererVersion, snapshot, slides, contentHash: fingerprint([rendererVersion, branding, deck]) };
  }
  const rendererVersion = ESTIMATE_ANALYTICS_RENDERER_VERSION;
  const services = servicesWithTrackingIds(id, estimate.services.map((service) => estimateServiceItemSchema.parse(service)));
  const snapshot: EstimateAnalyticsSnapshot = {
    estimate: { id, slug, clientName, companyName, contactName, services },
    branding,
    copy: ESTIMATE_ANALYTICS_COPY,
  };
  const customer = companyName?.trim() || contactName?.trim() || clientName;
  const slides: AnalyticsSlide[] = [
    { key: "cover", index: 0, kind: "cover", title: customer, titlePt: customer },
    { key: "about", index: 1, kind: "about", title: snapshot.copy.en.about, titlePt: snapshot.copy.pt.about },
    ...services.map((service, index): AnalyticsSlide => ({
      key: `service:${service.trackingId}`,
      index: index + 2,
      kind: service.comparison ? "comparison" : "service",
      title: service.title,
      titlePt: service.titlePt || service.title,
    })),
    {
      key: "closing", index: services.length + 2, kind: "closing",
      title: snapshot.copy.en.closing, titlePt: snapshot.copy.pt.closing,
    },
  ];
  const visible = {
    customer,
    coverSubtitle: companyName?.trim() && contactName?.trim() ? contactName.trim() : null,
    branding,
    copy: snapshot.copy,
    services: services.map((service) => ({
      trackingId: service.trackingId, section: service.section, sectionPt: service.sectionPt,
      title: service.title, titlePt: service.titlePt, subtitle: service.subtitle, subtitlePt: service.subtitlePt,
      description: service.description, descriptionPt: service.descriptionPt, reference: service.reference,
      priceBlock: service.comparison
        ? { comparison: service.comparison }
        : { price: service.price, pricePt: service.pricePt, features: service.features, featuresPt: service.featuresPt },
    })),
  };
  return { rendererVersion, snapshot, slides, contentHash: fingerprint([rendererVersion, visible]) };
}
