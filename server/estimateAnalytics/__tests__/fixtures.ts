import { randomUUID } from "node:crypto";
import {
  ESTIMATE_ANALYTICS_SCHEMA_VERSION, type EstimateAnalyticsEvent, type EstimateAnalyticsSessionInput,
} from "#shared/estimate-analytics.js";
import type { Estimate, EstimateServiceItem } from "#shared/schema.js";
import type { Deck } from "#shared/slides/schema.js";

export const fakeEstimateDate = new Date("2026-12-01T12:00:00.000Z");
export const fakeBranding = {
  companyName: "Demo Studio", logoAvatarFull: null, logoDark: null, logoMain: null, logoAvatarMark: null, logoIcon: null,
};

export function fakeService(overrides: Partial<EstimateServiceItem> = {}): EstimateServiceItem {
  return { type: "custom", title: "Sample website", description: "Three pages", price: "$500", features: [], order: 0, ...overrides } as EstimateServiceItem;
}

export function fakeEstimate(overrides: Partial<Estimate> = {}): Estimate {
  return {
    id: 42, slug: "demo-quote", clientName: "Demo Client", companyName: "Example Workshop",
    contactName: null, note: "Private draft note", services: [fakeService()],
    accessCode: "demo-only", thumbnailUrl: null, thumbnailSignature: null,
    createdAt: fakeEstimateDate, updatedAt: fakeEstimateDate, ...overrides,
  };
}

export function fakePublishedDeck(): Deck {
  return {
    version: 1,
    slides: [
      { id: "about", kind: "info", title: { en: "About the project" }, blocks: [] },
      { id: "not-public", kind: "info", hidden: true, title: { en: "Hidden draft wording" }, blocks: [] },
      {
        id: "website-option", kind: "option", title: { en: "Build a new website", pt: "Criar um site novo" },
        note: "Private slide note", source: { librarySlideId: "private-library-key" },
        blocks: [
          { id: "price", type: "price", amount: { en: "$500" }, note: { en: "Due on launch" }, placement: "headline" },
          { id: "example", type: "reference", title: { en: "Example project" }, url: "https://reference.example.test/" },
        ],
      },
      { id: "mid-deck-closing", kind: "closing", title: { en: "Contact us" }, blocks: [] },
      { id: "comparison", kind: "comparison", title: { en: "Compare options", pt: "Comparar opções" }, blocks: [] },
    ],
  };
}

export function fakeSessionInput(revisionId: string): EstimateAnalyticsSessionInput {
  return {
    schemaVersion: ESTIMATE_ANALYTICS_SCHEMA_VERSION, clientSessionId: randomUUID(), browserId: randomUUID(),
    revisionId, language: "en", viewportWidth: 390, viewportHeight: 844,
  };
}

type EventKind = EstimateAnalyticsEvent["type"];
type EventPayload<Kind extends EventKind> = Omit<
  Extract<EstimateAnalyticsEvent, { type: Kind }>,
  "id" | "type" | "offsetMs" | "slideKey" | "language" | "viewportWidth" | "viewportHeight"
>;

export function fakeEvent<Kind extends EventKind>(type: Kind, offsetMs: number, payload: EventPayload<Kind>,
  slideKey = "cover"): Extract<EstimateAnalyticsEvent, { type: Kind }> {
  return {
    id: randomUUID(), type, offsetMs, slideKey, language: "en", viewportWidth: 390, viewportHeight: 844, ...payload,
  } as Extract<EstimateAnalyticsEvent, { type: Kind }>;
}
