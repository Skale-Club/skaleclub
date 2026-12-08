import type {
  AnalyticsSlide, EstimateAnalyticsBatch, EstimateAnalyticsEventResponse,
  EstimateAnalyticsSessionInput, EstimateAnalyticsSessionResponse, EstimateAnalyticsSnapshot,
} from "#shared/estimate-analytics.js";

export interface EstimateAnalyticsRevision {
  id: string;
  estimateId: number;
  rendererVersion: string;
  gateVersion: number;
  createdAt: Date;
  slides: AnalyticsSlide[];
  snapshot: EstimateAnalyticsSnapshot;
}

export interface RevisionInput {
  estimateId: number;
  contentHash: string;
  rendererVersion: string;
  snapshot: EstimateAnalyticsSnapshot;
  slides: AnalyticsSlide[];
}

export interface GrantScope {
  estimateId: number;
  revisionId: string;
  gateVersion: number;
  // A transaction verifies the current gate again before writing events.
  gateMatches(accessCode: string | null): boolean;
  expiresAt: number;
}

export interface EstimateAnalyticsStore {
  prepareRevision(input: RevisionInput, now: Date, sourceRowVersion: string): Promise<EstimateAnalyticsRevision | null>;
  findRevision(estimateId: number, revisionId: string): Promise<EstimateAnalyticsRevision | null>;
  admitSession(scope: GrantScope, input: EstimateAnalyticsSessionInput, now: Date): Promise<EstimateAnalyticsSessionResponse | null>;
  appendBatch(scope: GrantScope, input: EstimateAnalyticsBatch, now: Date): Promise<EstimateAnalyticsEventResponse | null>;
  prune(now: Date): Promise<void>;
}
