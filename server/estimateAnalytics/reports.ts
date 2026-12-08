import { createHash } from "node:crypto";
import type { Pool } from "pg";
import {
  ESTIMATE_ANALYTICS_RETENTION_DAYS, type AnalyticsClickPoint, type AnalyticsDateRange,
  type AnalyticsDevice, type AnalyticsInterest, type AnalyticsInterestReason, type AnalyticsLanguage,
  type AnalyticsSlide, type AnalyticsSlideReading, type AnalyticsVisit, type EstimateAnalyticsFilters,
  type EstimateAnalyticsHeatmapResponse, type EstimateAnalyticsSessionsResponse, type EstimateAnalyticsSummaryResponse,
} from "#shared/estimate-analytics.js";

const DAY_MS = 86_400_000;
const MAX_RANGE_DAYS = 366;
const HEATMAP_SAMPLES = 300;

export function analyticsDateRange(filters: Pick<EstimateAnalyticsFilters, "from" | "to">, now = new Date()): AnalyticsDateRange | null {
  const to = filters.to ?? now.toISOString().slice(0, 10);
  const end = Date.parse(to);
  if (!Number.isFinite(end)) return null;
  const from = filters.from ?? new Date(end - (ESTIMATE_ANALYTICS_RETENTION_DAYS - 1) * DAY_MS).toISOString().slice(0, 10);
  const span = (end - Date.parse(from)) / DAY_MS + 1;
  return span >= 1 && span <= MAX_RANGE_DAYS ? { from, to } : null;
}

type InterestInput = {
  opens: number; lastViewedAt: string | null; distinctDays: number; uniqueVisitors: number;
  priceDwellSeconds: number; readToEnd: boolean; referenceClicks: number;
};

export function deriveEstimateInterest(input: InterestInput, now = new Date()): AnalyticsInterest {
  if (!input.opens || !input.lastViewedAt) return { level: "none", reasons: [] };
  const reasons: AnalyticsInterestReason[] = [];
  if (input.referenceClicks > 0) reasons.push("reference_click");
  if (input.readToEnd) reasons.push("read_to_end");
  if (input.priceDwellSeconds >= 30) reasons.push("price_dwell");
  if (input.uniqueVisitors >= 2) reasons.push("multiple_browsers");
  if (input.distinctDays >= 2) reasons.push("different_days");
  if (input.opens >= 3) reasons.push("many_opens");
  if (now.getTime() - Date.parse(input.lastViewedAt) >= 7 * DAY_MS) return { level: "cold", reasons: ["gone_quiet", ...reasons] };
  return { level: reasons.length >= 2 ? "hot" : "warm", reasons };
}

function dateString(value: Date | null): string | null {
  return value?.toISOString() ?? null;
}

type FilterValue = number | string;
type ReadingRow = {
  revision_id: string; slide_key: string; visited_sessions: string;
  active_seconds: string; price_seconds: string; reference_seconds: string; body_seconds: string; reference_clicks: string;
};
type VisitRow = {
  id: string; browser_id: string; revision_id: string; opened_at: Date; last_event_at: Date;
  active_seconds: number; device: AnalyticsDevice; language: AnalyticsLanguage; visited_slides: string; reference_clicks: string;
};
type DailyRow = {
  opens: string; active_seconds: string; reference_clicks: string; price_seconds: string;
  distinct_days: string; last_open_at: Date | null; mobile: string; tablet: string; desktop: string;
};
type ParticipationRow = DailyRow & { visitors: string };

// SQL fragments contain only fixed column names. All filter values use parameters.
function whereFor(estimateId: number, range: AnalyticsDateRange, filters: EstimateAnalyticsFilters, kind: "daily" | "session" | "event") {
  const values: FilterValue[] = [estimateId, range.from, range.to];
  let sessionText = kind === "daily"
    ? "s.estimate_id = $1 AND s.day BETWEEN $2::date AND $3::date"
    : "s.estimate_id = $1 AND s.opened_at IS NOT NULL AND s.opened_at >= ($2::date::timestamp AT TIME ZONE 'UTC') AND s.opened_at < (($3::date + 1)::timestamp AT TIME ZONE 'UTC')";
  if (filters.revisionId) {
    values.push(filters.revisionId);
    sessionText += ` AND s.revision_id = $${values.length}`;
  }
  let eventText = "";
  if (kind === "event") {
    const dimensions = [
      ["language", filters.language], ["device", filters.device], ["viewport_width", filters.viewportWidth],
      ["viewport_height", filters.viewportHeight], ["slide_key", filters.slideKey],
    ] as const;
    for (const [column, value] of dimensions) {
      if (value === undefined) continue;
      values.push(value);
      eventText += ` AND e.${column} = $${values.length}`;
    }
  }
  return { text: sessionText + eventText, sessionText, eventText, values };
}

function mapReading(row: ReadingRow): AnalyticsSlideReading {
  return {
    revisionId: row.revision_id, slideKey: row.slide_key,
    visitedSessions: Number(row.visited_sessions), activeSeconds: Number(row.active_seconds),
    priceDwellSeconds: Number(row.price_seconds), referenceDwellSeconds: Number(row.reference_seconds),
    bodyDwellSeconds: Number(row.body_seconds), referenceClicks: Number(row.reference_clicks),
  };
}

function encodeCursor(row: VisitRow): string {
  return Buffer.from(JSON.stringify([row.opened_at.toISOString(), row.id])).toString("base64url");
}

function decodeCursor(cursor: string): [string, string] | null {
  try {
    const [date, id] = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as [unknown, unknown];
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(date) ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString() !== date ||
      typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) return null;
    return [date, id];
  } catch {
    return null;
  }
}

function visitorLabel(estimateId: number, browserId: string): string {
  return `Browser ${createHash("sha256").update(`${estimateId}:${browserId}`).digest("hex").slice(0, 8)}`;
}

export class PostgresEstimateAnalyticsReports {
  constructor(private readonly pool: Pool) {}

  private async slideReadings(estimateId: number, range: AnalyticsDateRange, filters: EstimateAnalyticsFilters) {
    const where = whereFor(estimateId, range, filters, "event");
    const { rows } = await this.pool.query<ReadingRow>(`
      SELECT s.revision_id, e.slide_key, count(DISTINCT s.id) AS visited_sessions,
        COALESCE(sum(e.seconds) FILTER (WHERE e.type = 'heartbeat'), 0) AS active_seconds,
        COALESCE(sum(e.seconds) FILTER (WHERE e.type = 'dwell' AND e.target = 'price'), 0) AS price_seconds,
        COALESCE(sum(e.seconds) FILTER (WHERE e.type = 'dwell' AND e.target = 'reference'), 0) AS reference_seconds,
        COALESCE(sum(e.seconds) FILTER (WHERE e.type = 'dwell' AND e.target = 'body'), 0) AS body_seconds,
        count(*) FILTER (WHERE e.type = 'click' AND e.target = 'reference') AS reference_clicks
      FROM public.estimate_analytics_sessions s JOIN public.estimate_analytics_events e ON e.session_id = s.id
      WHERE ${where.text}
      GROUP BY s.revision_id, e.slide_key ORDER BY s.revision_id, e.slide_key
    `, where.values);
    return rows.map(mapReading);
  }

  async summary(estimateId: number, range: AnalyticsDateRange, filters: EstimateAnalyticsFilters, enabled: boolean,
    now = new Date()): Promise<EstimateAnalyticsSummaryResponse> {
    const legacy = await this.pool.query<{ opens: string; last_viewed_at: Date | null }>(`
      SELECT count(*) AS opens, max(viewed_at) AS last_viewed_at
      FROM public.estimate_views WHERE estimate_id = $1 AND viewed_at >= $2::date AND viewed_at < $3::date + 1
    `, [estimateId, range.from, range.to]);
    const baseline = {
      legacyOpens: Number(legacy.rows[0].opens),
      legacyLastViewedAt: dateString(legacy.rows[0].last_viewed_at),
    };
    if (!enabled) return {
      available: false, range, perSlide: [], revisions: [],
      summary: {
        ...baseline, countBasis: "qualified_opens", qualifiedOpens: 0, lifetimeQualifiedOpens: 0, uniqueVisitors: 0,
        totalActiveSeconds: 0, lastViewedAt: null, referenceClicks: 0,
        deviceSplit: { mobile: 0, tablet: 0, desktop: 0 }, interest: { level: "none", reasons: [] },
      },
    };

    const dailyWhere = whereFor(estimateId, range, filters, "daily");
    const visitWhere = whereFor(estimateId, range, filters, "session");
    const eventWhere = whereFor(estimateId, range, filters, "event");
    const participation = Boolean(eventWhere.eventText);
    const [totals, lifetime, visitors, finishedReading, perSlide, revisions] = await Promise.all([
      participation ? this.pool.query<ParticipationRow>(`
        WITH matching_visits AS (
          SELECT s.id, s.browser_id, s.opened_at,
            (array_agg(e.device ORDER BY e.offset_ms, e.received_at, e.event_id))[1] AS device,
            max(e.received_at) AS last_activity_at,
            sum(e.seconds) FILTER (WHERE e.type = 'heartbeat') AS active_seconds,
            count(*) FILTER (WHERE e.type = 'click' AND e.target = 'reference') AS reference_clicks,
            sum(e.seconds) FILTER (WHERE e.type = 'dwell' AND e.target = 'price') AS price_seconds
          FROM public.estimate_analytics_sessions s JOIN public.estimate_analytics_events e ON e.session_id = s.id
          WHERE ${eventWhere.text} GROUP BY s.id
        )
        SELECT count(*) AS opens, count(DISTINCT browser_id) AS visitors,
          count(DISTINCT (opened_at AT TIME ZONE 'UTC')::date) AS distinct_days,
          max(last_activity_at) AS last_open_at,
          COALESCE(sum(active_seconds), 0) AS active_seconds,
          COALESCE(sum(reference_clicks), 0) AS reference_clicks,
          COALESCE(sum(price_seconds), 0) AS price_seconds,
          count(*) FILTER (WHERE device = 'mobile') AS mobile,
          count(*) FILTER (WHERE device = 'tablet') AS tablet,
          count(*) FILTER (WHERE device = 'desktop') AS desktop
        FROM matching_visits
      `, eventWhere.values) : this.pool.query<DailyRow>(`
        SELECT COALESCE(sum(s.opens), 0) AS opens, COALESCE(sum(s.active_seconds), 0) AS active_seconds,
          COALESCE(sum(s.reference_clicks), 0) AS reference_clicks, COALESCE(sum(s.price_dwell_seconds), 0) AS price_seconds,
          count(DISTINCT s.day) FILTER (WHERE s.opens > 0) AS distinct_days, max(s.last_open_at) AS last_open_at,
          COALESCE(sum(s.opens) FILTER (WHERE s.device = 'mobile'), 0) AS mobile,
          COALESCE(sum(s.opens) FILTER (WHERE s.device = 'tablet'), 0) AS tablet,
          COALESCE(sum(s.opens) FILTER (WHERE s.device = 'desktop'), 0) AS desktop
        FROM public.estimate_analytics_daily s WHERE ${dailyWhere.text}
      `, dailyWhere.values),
      this.pool.query<{ opens: string }>(`
        SELECT COALESCE(sum(opens), 0) AS opens FROM public.estimate_analytics_daily WHERE estimate_id = $1
      `, [estimateId]),
      participation ? undefined : this.pool.query<{ visitors: string }>(`
        SELECT count(DISTINCT s.browser_id) AS visitors FROM public.estimate_analytics_sessions s WHERE ${visitWhere.text}
      `, visitWhere.values),
      this.pool.query<{ qualified: boolean }>(`
        SELECT EXISTS (
          SELECT 1 FROM public.estimate_analytics_sessions s
          JOIN public.estimate_analytics_revisions r ON r.id = s.revision_id
          JOIN public.estimate_analytics_events e ON e.session_id = s.id
          JOIN LATERAL jsonb_to_recordset(r.slides) AS slide(key text, kind text) ON slide.key = e.slide_key
          CROSS JOIN LATERAL (
            SELECT count(*) AS total FROM jsonb_to_recordset(r.slides) AS manifest(kind text)
            WHERE manifest.kind IN ('service', 'comparison')
          ) content
          WHERE ${eventWhere.text} AND e.type IN ('open', 'slide_enter', 'heartbeat') AND content.total > 0
          GROUP BY s.id, r.id, content.total
          HAVING bool_or(e.slide_key = (r.slides -> -1 ->> 'key')) AND
            count(DISTINCT e.slide_key) FILTER (WHERE slide.kind IN ('service', 'comparison')) >= ceil(content.total * 0.8)
        ) AS qualified
      `, eventWhere.values),
      this.slideReadings(estimateId, range, filters),
      this.pool.query<{ id: string; renderer_version: string; created_at: Date; slides: AnalyticsSlide[] }>(`
        SELECT id, renderer_version, created_at, slides FROM public.estimate_analytics_revisions
        WHERE estimate_id = $1 ORDER BY last_granted_at DESC, id DESC
      `, [estimateId]),
    ]);
    const row = totals.rows[0];
    const qualifiedOpens = Number(row.opens);
    const uniqueVisitors = Number("visitors" in row ? row.visitors : visitors?.rows[0].visitors);
    const lastViewedAt = dateString(row.last_open_at);
    const referenceClicks = Number(row.reference_clicks);
    return {
      available: true, range, perSlide,
      revisions: revisions.rows.map((revision) => ({
        revisionId: revision.id, rendererVersion: revision.renderer_version,
        createdAt: revision.created_at.toISOString(), slides: revision.slides,
      })),
      summary: {
        ...baseline, countBasis: participation ? "event_participation" : "qualified_opens",
        qualifiedOpens, lifetimeQualifiedOpens: Number(lifetime.rows[0].opens),
        uniqueVisitors, totalActiveSeconds: Number(row.active_seconds), lastViewedAt, referenceClicks,
        deviceSplit: { mobile: Number(row.mobile), tablet: Number(row.tablet), desktop: Number(row.desktop) },
        interest: deriveEstimateInterest({
          opens: qualifiedOpens, lastViewedAt, distinctDays: Number(row.distinct_days), uniqueVisitors,
          priceDwellSeconds: Number(row.price_seconds), readToEnd: finishedReading.rows[0].qualified, referenceClicks,
        }, now),
      },
    };
  }

  async sessions(estimateId: number, range: AnalyticsDateRange, filters: EstimateAnalyticsFilters,
    cursor?: string, limit = 25): Promise<EstimateAnalyticsSessionsResponse | null> {
    const where = whereFor(estimateId, range, filters, "event");
    const participation = Boolean(where.eventText);
    let visitWhere = where.sessionText;
    if (participation) {
      visitWhere += ` AND EXISTS (SELECT 1 FROM public.estimate_analytics_events e WHERE e.session_id = s.id${where.eventText})`;
    }
    if (cursor) {
      const decoded = decodeCursor(cursor);
      if (!decoded) return null;
      const offset = where.values.length;
      where.values.push(...decoded);
      visitWhere += ` AND (s.opened_at, s.id) < ($${offset + 1}::timestamptz, $${offset + 2}::uuid)`;
    }
    where.values.push(limit + 1);
    const { rows } = await this.pool.query<VisitRow>(`
      WITH visits AS (
        SELECT s.id, s.browser_id, s.revision_id, s.opened_at, s.last_event_at, s.active_seconds, s.device, s.language
        FROM public.estimate_analytics_sessions s WHERE ${visitWhere}
        ORDER BY s.opened_at DESC, s.id DESC LIMIT $${where.values.length}
      )
      SELECT v.id, v.browser_id, v.revision_id, v.opened_at, reading.visited_slides, reading.reference_clicks,
        ${participation ? "reading" : "v"}.last_event_at, ${participation ? "reading" : "v"}.active_seconds,
        ${participation ? "reading" : "v"}.device, ${participation ? "reading" : "v"}.language
      FROM visits v CROSS JOIN LATERAL (
        SELECT count(DISTINCT e.slide_key) AS visited_slides,
          count(*) FILTER (WHERE e.type = 'click' AND e.target = 'reference') AS reference_clicks,
          max(e.received_at) AS last_event_at,
          COALESCE(sum(e.seconds) FILTER (WHERE e.type = 'heartbeat'), 0)::integer AS active_seconds,
          (array_agg(e.device ORDER BY e.offset_ms, e.received_at, e.event_id))[1] AS device,
          (array_agg(e.language ORDER BY e.offset_ms, e.received_at, e.event_id))[1] AS language
        FROM public.estimate_analytics_events e WHERE e.session_id = v.id${where.eventText}
      ) reading
      ORDER BY v.opened_at DESC, v.id DESC
    `, where.values);
    const page = rows.slice(0, limit);
    const sessions: AnalyticsVisit[] = page.map((row) => ({
      sessionId: row.id, visitorLabel: visitorLabel(estimateId, row.browser_id),
      revisionId: row.revision_id, openedAt: row.opened_at.toISOString(), lastEventAt: row.last_event_at.toISOString(),
      activeSeconds: row.active_seconds, device: row.device, language: row.language,
      visitedSlides: Number(row.visited_slides), referenceClicks: Number(row.reference_clicks),
    }));
    return { sessions, nextCursor: rows.length > limit ? encodeCursor(page[page.length - 1]) : null };
  }

  async heatmap(estimateId: number, range: AnalyticsDateRange, filters: EstimateAnalyticsFilters): Promise<EstimateAnalyticsHeatmapResponse> {
    type ClickRow = {
      slide_key: string; x_pct: number; y_px: number; content_width: number; content_height: number;
      target: AnalyticsClickPoint["target"]; viewport_width: number; viewport_height: number; language: AnalyticsLanguage; total: string;
    };
    const where = whereFor(estimateId, range, filters, "event");
    const compatible = whereFor(estimateId, range, { ...filters, viewportWidth: undefined, viewportHeight: undefined }, "event");
    const [clicks, attention, layouts] = await Promise.all([
      this.pool.query<ClickRow>(`
        SELECT e.slide_key, e.x_pct, e.y_px, e.content_width, e.content_height, e.target,
          e.viewport_width, e.viewport_height, e.language, count(*) OVER () AS total
        FROM public.estimate_analytics_sessions s JOIN public.estimate_analytics_events e ON e.session_id = s.id
        WHERE ${where.text} AND e.type = 'click'
        ORDER BY md5(e.event_id::text), e.session_id, e.event_id LIMIT ${HEATMAP_SAMPLES}
      `, where.values),
      this.slideReadings(estimateId, range, filters),
      this.pool.query<{ width: number; height: number }>(`
        SELECT DISTINCT e.viewport_width AS width, e.viewport_height AS height FROM public.estimate_analytics_sessions s
        JOIN public.estimate_analytics_events e ON e.session_id = s.id
        WHERE ${compatible.text} ORDER BY width, height
      `, compatible.values),
    ]);
    const points = clicks.rows.map((row): AnalyticsClickPoint => ({
      slideKey: row.slide_key, xPct: row.x_pct, yPx: row.y_px, contentWidth: row.content_width, contentHeight: row.content_height,
      target: row.target, viewportWidth: row.viewport_width, viewportHeight: row.viewport_height, language: row.language,
    }));
    return {
      points, sampledCount: points.length, totalClicks: Number(clicks.rows[0]?.total ?? 0),
      attention, viewportWidths: [...new Set(layouts.rows.map((row) => row.width))], viewports: layouts.rows,
    };
  }
}
