import {
  ESTIMATE_ANALYTICS_OPEN_MS, ESTIMATE_ANALYTICS_SESSION_MS,
  type EstimateAnalyticsEvent,
} from "#shared/estimate-analytics.js";

export type DwellOffsets = Partial<Record<"body" | "price" | "reference", number>>;

export interface SessionEventState {
  openedAt: Date | null;
  activeSeconds: number;
  heartbeatOffsetMs: number;
  dwellOffsets: DwellOffsets;
}

const MAX_CLIENT_CLOCK_LEAD_MS = 2_000;

/** The server bounds elapsed time and each independent dwell stream. */
export function acceptSessionEvents({
  prior, events, alreadyAccepted, slideKeys, elapsedMs, now,
}: {
  prior: SessionEventState;
  events: EstimateAnalyticsEvent[];
  alreadyAccepted: Set<string>;
  slideKeys: Set<string>;
  elapsedMs: number;
  now: Date;
}) {
  const state = { ...prior, dwellOffsets: { ...prior.dwellOffsets } };
  const accepted: EstimateAnalyticsEvent[] = [];
  const seen = new Set(alreadyAccepted);
  let duplicates = 0;
  const ordered = [...events].sort((a, b) =>
    a.offsetMs - b.offsetMs || Number(b.type === "open") - Number(a.type === "open"),
  );

  for (const event of ordered) {
    if (seen.has(event.id) || (event.type === "open" && state.openedAt)) {
      duplicates++;
      continue;
    }
    if (!slideKeys.has(event.slideKey) || event.offsetMs > elapsedMs + MAX_CLIENT_CLOCK_LEAD_MS) continue;
    if (event.type === "open") {
      if (event.offsetMs < ESTIMATE_ANALYTICS_OPEN_MS || elapsedMs < ESTIMATE_ANALYTICS_OPEN_MS) continue;
      state.openedAt = now;
    } else if (!state.openedAt) {
      continue;
    }
    const boundedOffset = Math.min(event.offsetMs, elapsedMs, ESTIMATE_ANALYTICS_SESSION_MS);
    let measured = event;
    if (event.type === "heartbeat") {
      const credit = Math.min(event.seconds, Math.floor((boundedOffset - state.heartbeatOffsetMs) / 1_000),
        Math.floor(elapsedMs / 1_000) - state.activeSeconds, 3_600 - state.activeSeconds);
      if (credit <= 0) continue;
      // Remember the client's interval boundary even when the server trims
      // its credit. A new ID cannot claim the same interval a second time.
      state.heartbeatOffsetMs = event.offsetMs;
      state.activeSeconds += credit;
      measured = { ...event, seconds: credit };
    } else if (event.type === "dwell") {
      const previousOffset = state.dwellOffsets[event.target] ?? 0;
      const credit = Math.min(event.seconds, Math.floor((boundedOffset - previousOffset) / 1_000));
      if (credit <= 0) continue;
      state.dwellOffsets[event.target] = event.offsetMs;
      measured = { ...event, seconds: credit };
    }
    seen.add(event.id);
    accepted.push(measured);
  }

  return { state, accepted, duplicates };
}
