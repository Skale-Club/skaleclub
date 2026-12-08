import type { EstimateAnalyticsEvent, EstimateAnalyticsSessionResponse } from '@shared/estimate-analytics';

export const ANALYTICS_IDLE_MS = 60_000;
export const ANALYTICS_MAX_QUEUE = 200;
const TRANSPORT_BATCH_SIZE = 24; // Reserve one slot for the canonical open on every request.

export interface AnalyticsCountingMode { slug: string; mode: 'legacy' | 'detailed' }
export function selectAnalyticsCountingMode(previous: AnalyticsCountingMode | null, slug: string, hasDescriptor: boolean): AnalyticsCountingMode {
  return previous?.slug === slug ? previous : { slug, mode: hasDescriptor ? 'detailed' : 'legacy' };
}

/** Integrate the preceding state, closing an idle interval before fresh input. */
export class ReadingClock {
  private previous: { at: number; eligible: boolean; activeUntil: number } | undefined;
  sample(at: number, eligible: boolean, activeUntil: number): number {
    const old = this.previous;
    this.previous = { at, eligible, activeUntil };
    if (!old?.eligible) return 0;
    return Math.max(0, Math.min(at, old.activeUntil) - old.at);
  }
}

export interface PendingAnalyticsBatch {
  events: EstimateAnalyticsEvent[];
  attempts: number;
}

/** Stable event IDs survive retries and the final beacon's overlap with fetch. */
export class AnalyticsQueue {
  private pending: EstimateAnalyticsEvent[] = [];
  private inFlight: PendingAnalyticsBatch | null = null;
  stopped = false;
  push(event: EstimateAnalyticsEvent) {
    if (this.stopped) return;
    // Preserve the canonical open, dropping newer low-priority samples at capacity.
    if (this.pending.length + (this.inFlight?.events.length ?? 0) >= ANALYTICS_MAX_QUEUE) return;
    this.pending.push(event);
  }
  begin(): PendingAnalyticsBatch | null {
    if (this.stopped) return null;
    if (this.inFlight) return this.inFlight;
    if (!this.pending.length) return null;
    this.inFlight = { events: this.pending.splice(0, TRANSPORT_BATCH_SIZE), attempts: 0 };
    return this.inFlight;
  }
  acknowledge(batch: PendingAnalyticsBatch) {
    if (this.inFlight === batch) this.inFlight = null;
  }
  stop() {
    this.stopped = true;
    this.pending = [];
    this.inFlight = null;
  }
  beaconEvents(): EstimateAnalyticsEvent[][] {
    const all = [...(this.inFlight?.events ?? []), ...this.pending];
    const chunks: EstimateAnalyticsEvent[][] = [];
    for (let i = 0; i < Math.min(all.length, ANALYTICS_MAX_QUEUE); i += TRANSPORT_BATCH_SIZE) chunks.push(all.slice(i, i + TRANSPORT_BATCH_SIZE));
    return chunks;
  }
  get size() { return this.pending.length + (this.inFlight?.events.length ?? 0); }
}

/** Any independently delivered batch can qualify the visit before its samples. */
export function includeCanonicalOpen(events: EstimateAnalyticsEvent[], open: EstimateAnalyticsEvent | undefined) {
  return open && !events.some(event => event.id === open.id) ? [open, ...events] : events;
}

export function isAnalyticsSession(value: unknown): value is EstimateAnalyticsSessionResponse {
  if (!value || typeof value !== 'object') return false;
  const row = value as Partial<EstimateAnalyticsSessionResponse>;
  return typeof row.sessionId === 'string' && /^[0-9a-f-]{36}$/i.test(row.sessionId)
    && Number.isFinite(Date.parse(row.startedAt ?? '')) && Number.isFinite(Date.parse(row.expiresAt ?? ''));
}

export function projectAnalyticsPoint(point: { xPct: number; yPx: number; contentHeight: number }, width: number, height: number) {
  return { x: width * point.xPct / 100, y: point.contentHeight > 0 ? height * point.yPx / point.contentHeight : 0 };
}

export function formatReadingTime(seconds: number, locale: 'en' | 'pt') {
  const safe = Math.max(0, Math.floor(seconds));
  if (safe < 60) return `${safe}s`;
  const minutes = Math.floor(safe / 60);
  return safe % 60 ? `${minutes}m ${safe % 60}s` : `${minutes}m`;
}
