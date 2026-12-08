import { z } from "zod";
import type { EstimateServiceItem } from "./schema/estimates.js";
import type { Deck } from "./slides/schema.js";

export const ESTIMATE_ANALYTICS_SCHEMA_VERSION = 1;
export const ESTIMATE_ANALYTICS_RENDERER_VERSION = "estimate-analytics-v2";
export const ESTIMATE_ANALYTICS_DECK_RENDERER_VERSION = "estimate-analytics-deck-v1";
export const ESTIMATE_ANALYTICS_SUPPORTED_RENDERERS = [
  ESTIMATE_ANALYTICS_RENDERER_VERSION,
  ESTIMATE_ANALYTICS_DECK_RENDERER_VERSION,
] as const;
export type EstimateAnalyticsRendererVersion = (typeof ESTIMATE_ANALYTICS_SUPPORTED_RENDERERS)[number];

export function isSupportedEstimateAnalyticsRenderer(version: string): version is EstimateAnalyticsRendererVersion {
  return ESTIMATE_ANALYTICS_SUPPORTED_RENDERERS.some((supported) => supported === version);
}

export const ESTIMATE_ANALYTICS_MAX_EVENTS = 25;
export const ESTIMATE_ANALYTICS_MAX_BATCH_BYTES = 32_768;
export const ESTIMATE_ANALYTICS_SESSION_MS = 3_600_000;
export const ESTIMATE_ANALYTICS_OPEN_MS = 2_000;
export const ESTIMATE_ANALYTICS_RETENTION_DAYS = 90;

export const analyticsLanguageSchema = z.enum(["en", "pt-BR"]);
export const analyticsDeviceSchema = z.enum(["mobile", "tablet", "desktop"]);
export type AnalyticsLanguage = z.infer<typeof analyticsLanguageSchema>;
export type AnalyticsDevice = z.infer<typeof analyticsDeviceSchema>;

export function analyticsDeviceForWidth(width: number): AnalyticsDevice {
  return width < 640 ? "mobile" : width < 1024 ? "tablet" : "desktop";
}

export const analyticsUuidSchema = z.uuid().transform((value) => value.toLowerCase());
const viewportWidth = z.number().int().min(1).max(8192);
const viewportHeight = z.number().int().min(1).max(8192);
export const estimateAnalyticsSlideKeySchema = z.string().regex(/^(?:cover|about|closing|(?:service|deck):[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})$/)
  .transform((value) => value.toLowerCase());
const base = {
  id: analyticsUuidSchema,
  offsetMs: z.number().int().min(0).max(ESTIMATE_ANALYTICS_SESSION_MS),
  slideKey: estimateAnalyticsSlideKeySchema,
  language: analyticsLanguageSchema,
  viewportWidth,
  viewportHeight,
};
const seconds = z.number().int().min(1).max(60);
const dwellTarget = z.enum(["body", "price", "reference"]);
const clickTarget = z.enum(["body", "price", "reference", "contact"]);
const clickEvent = z.strictObject({
  ...base, type: z.literal("click"), target: clickTarget,
  xPct: z.number().min(0).max(100),
  yPx: z.number().min(0).max(200_000),
  contentWidth: z.number().int().min(1).max(8192),
  contentHeight: z.number().int().min(1).max(200_000),
}).refine((event) => event.yPx <= event.contentHeight, { path: ["yPx"] });

export const estimateAnalyticsEventSchema = z.discriminatedUnion("type", [
  z.strictObject({ ...base, type: z.literal("open") }),
  z.strictObject({ ...base, type: z.literal("slide_enter") }),
  z.strictObject({ ...base, type: z.literal("slide_leave") }),
  z.strictObject({ ...base, type: z.literal("heartbeat"), seconds }),
  z.strictObject({ ...base, type: z.literal("dwell"), seconds, target: dwellTarget }),
  z.strictObject({ ...base, type: z.literal("scroll_milestone"), scrollPct: z.union([z.literal(25), z.literal(50), z.literal(75), z.literal(100)]) }),
  clickEvent,
  z.strictObject({ ...base, type: z.literal("print") }),
]);

export const estimateAnalyticsSessionSchema = z.strictObject({
  schemaVersion: z.literal(ESTIMATE_ANALYTICS_SCHEMA_VERSION),
  clientSessionId: analyticsUuidSchema,
  browserId: analyticsUuidSchema,
  revisionId: analyticsUuidSchema,
  language: analyticsLanguageSchema,
  viewportWidth,
  viewportHeight,
});

export const estimateAnalyticsBatchSchema = z.strictObject({
  schemaVersion: z.literal(ESTIMATE_ANALYTICS_SCHEMA_VERSION),
  sessionId: analyticsUuidSchema,
  revisionId: analyticsUuidSchema,
  events: z.array(estimateAnalyticsEventSchema).min(1).max(ESTIMATE_ANALYTICS_MAX_EVENTS),
});

export type EstimateAnalyticsEvent = z.infer<typeof estimateAnalyticsEventSchema>;
export type EstimateAnalyticsEventType = EstimateAnalyticsEvent["type"];
export type EstimateAnalyticsSessionInput = z.infer<typeof estimateAnalyticsSessionSchema>;
export type EstimateAnalyticsBatch = z.infer<typeof estimateAnalyticsBatchSchema>;
export type EstimateAnalyticsClick = Extract<EstimateAnalyticsEvent, { type: "click" }>;

export interface AnalyticsSlide {
  key: string;
  index: number;
  kind: "cover" | "about" | "service" | "comparison" | "closing";
  title: string;
  titlePt: string;
}

export interface EstimateAnalyticsDescriptor {
  schemaVersion: typeof ESTIMATE_ANALYTICS_SCHEMA_VERSION;
  rendererVersion: EstimateAnalyticsRendererVersion;
  revisionId: string;
  expiresAt: string;
  slides: AnalyticsSlide[];
  branding: AnalyticsBranding;
  copy: typeof ESTIMATE_ANALYTICS_COPY;
}

export interface EstimateAnalyticsSessionResponse {
  sessionId: string;
  startedAt: string;
  expiresAt: string;
}

export interface EstimateAnalyticsEventResponse {
  accepted: number;
  duplicates: number;
}

export interface AnalyticsBranding {
  companyName: string | null;
  logoAvatarFull: string | null;
  logoDark: string | null;
  logoMain: string | null;
  logoAvatarMark: string | null;
  logoIcon: string | null;
}

export const ESTIMATE_ANALYTICS_COPY = {
  en: {
    proposalFor: "Proposal for",
    about: "About Skale Club",
    tagline: "We help businesses grow smarter.",
    aboutBody: "Skale Club is a company that helps businesses automate growth, close more deals, and deliver standout client experiences.",
    closing: "Let's grow your business.",
    closingBody: "Ready when you are.",
  },
  pt: {
    proposalFor: "Proposta para",
    about: "Sobre a Skale Club",
    tagline: "Ajudamos empresas a crescerem de forma mais inteligente.",
    aboutBody: "A Skale Club é uma agência de marketing digital e vendas que ajuda empresas a automatizar o crescimento, fechar mais negócios e oferecer experiências excepcionais aos clientes.",
    closing: "Vamos fazer seu negócio crescer.",
    closingBody: "Quando você estiver pronto, nós estamos.",
  },
} as const;

export interface EstimateAnalyticsSnapshot {
  estimate: {
    id: number;
    slug: string;
    clientName: string;
    companyName: string | null;
    contactName: string | null;
    services: EstimateServiceItem[];
    renderer?: "slides";
    deck?: Deck;
  };
  branding: AnalyticsBranding;
  copy: typeof ESTIMATE_ANALYTICS_COPY;
}

export interface AnalyticsRevisionEntry {
  revisionId: string;
  rendererVersion: string;
  createdAt: string;
  slides: AnalyticsSlide[];
}

export interface EstimateAnalyticsRevisionResponse extends AnalyticsRevisionEntry {
  snapshot: EstimateAnalyticsSnapshot;
}

export interface AnalyticsDateRange { from: string; to: string }
export interface EstimateAnalyticsFilters extends Partial<AnalyticsDateRange> {
  revisionId?: string;
  language?: AnalyticsLanguage;
  device?: AnalyticsDevice;
  viewportWidth?: number;
  viewportHeight?: number;
  slideKey?: string;
}

export type AnalyticsInterestReason = "many_opens" | "different_days" | "multiple_browsers" |
  "price_dwell" | "read_to_end" | "reference_click" | "gone_quiet";

export interface AnalyticsInterest {
  level: "none" | "cold" | "warm" | "hot";
  reasons: AnalyticsInterestReason[];
}

export interface AnalyticsSlideReading {
  revisionId: string;
  slideKey: string;
  visitedSessions: number;
  activeSeconds: number;
  priceDwellSeconds: number;
  referenceDwellSeconds: number;
  bodyDwellSeconds: number;
  referenceClicks: number;
}

export interface EstimateAnalyticsSummary {
  legacyOpens: number;
  legacyLastViewedAt: string | null;
  /** Interaction filters count retained qualified visits with at least one matching event. */
  countBasis: "qualified_opens" | "event_participation";
  qualifiedOpens: number;
  lifetimeQualifiedOpens: number;
  /** Only retained qualified sessions can contribute a browser identifier. */
  uniqueVisitors: number;
  totalActiveSeconds: number;
  lastViewedAt: string | null;
  referenceClicks: number;
  deviceSplit: Record<AnalyticsDevice, number>;
  interest: AnalyticsInterest;
}

export interface EstimateAnalyticsSummaryResponse {
  available: boolean;
  range: AnalyticsDateRange;
  summary: EstimateAnalyticsSummary;
  perSlide: AnalyticsSlideReading[];
  revisions: AnalyticsRevisionEntry[];
}

export interface AnalyticsVisit {
  sessionId: string;
  visitorLabel: string;
  revisionId: string;
  openedAt: string;
  lastEventAt: string;
  activeSeconds: number;
  device: AnalyticsDevice;
  language: AnalyticsLanguage;
  visitedSlides: number;
  referenceClicks: number;
}

export interface EstimateAnalyticsSessionsResponse {
  sessions: AnalyticsVisit[];
  nextCursor: string | null;
}

export type AnalyticsClickPoint = Pick<EstimateAnalyticsClick, "slideKey" | "xPct" | "yPx" | "contentWidth" |
  "contentHeight" | "target" | "viewportWidth" | "viewportHeight" | "language">;

export interface EstimateAnalyticsHeatmapResponse {
  points: AnalyticsClickPoint[];
  sampledCount: number;
  totalClicks: number;
  attention: AnalyticsSlideReading[];
  viewportWidths: number[];
  viewports: { width: number; height: number }[];
}
