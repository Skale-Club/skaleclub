import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import {
  analyticsDeviceForWidth, ESTIMATE_ANALYTICS_SUPPORTED_RENDERERS, ESTIMATE_ANALYTICS_RETENTION_DAYS, ESTIMATE_ANALYTICS_SESSION_MS,
  type EstimateAnalyticsBatch, type EstimateAnalyticsEvent, type EstimateAnalyticsSessionInput,
} from "#shared/estimate-analytics.js";
import { acceptSessionEvents, type SessionEventState } from "./events.js";
import type { EstimateAnalyticsRevision, EstimateAnalyticsStore, GrantScope, RevisionInput } from "./store.js";

type RevisionRow = {
  id: string;
  estimate_id: number;
  renderer_version: string;
  gate_version: number;
  created_at: Date;
  slides: EstimateAnalyticsRevision["slides"];
  snapshot: EstimateAnalyticsRevision["snapshot"];
};
type SessionRow = {
  id: string;
  started_at: Date;
  expires_at: Date;
  revision_id: string;
  browser_id: string;
  opened_at: Date | null;
  active_seconds: number;
  heartbeat_offset_ms: number;
  dwell_offsets: SessionEventState["dwellOffsets"];
};

function mapRevision(row: RevisionRow): EstimateAnalyticsRevision {
  return {
    id: row.id, estimateId: row.estimate_id, rendererVersion: row.renderer_version,
    gateVersion: row.gate_version, createdAt: row.created_at, slides: row.slides, snapshot: row.snapshot,
  };
}

function eventRecord(event: EstimateAnalyticsEvent) {
  return {
    event_id: event.id, type: event.type, offset_ms: event.offsetMs, slide_key: event.slideKey,
    language: event.language, viewport_width: event.viewportWidth, viewport_height: event.viewportHeight,
    device: analyticsDeviceForWidth(event.viewportWidth),
    seconds: "seconds" in event ? event.seconds : null,
    target: "target" in event ? event.target : null,
    scroll_pct: event.type === "scroll_milestone" ? event.scrollPct : null,
    x_pct: event.type === "click" ? event.xPct : null,
    y_px: event.type === "click" ? event.yPx : null,
    content_width: event.type === "click" ? event.contentWidth : null,
    content_height: event.type === "click" ? event.contentHeight : null,
  };
}

export class PostgresEstimateAnalyticsStore implements EstimateAnalyticsStore {
  constructor(private readonly pool: Pool) {}

  private async transaction<T>(run: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await run(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  async prepareRevision(input: RevisionInput, now: Date, sourceRowVersion: string): Promise<EstimateAnalyticsRevision | null> {
    if (!input.slides.length) return null;
    return this.transaction(async (client) => {
      // The caller read this version alongside the proposal and its access code.
      // The estimate lock serializes proof issuance with the gate-rotation trigger.
      const current = await client.query(
        "SELECT id FROM public.estimates WHERE id = $1 AND xmin::text = $2 FOR SHARE",
        [input.estimateId, sourceRowVersion],
      );
      if (!current.rowCount) return null;
      const { rows } = await client.query<RevisionRow>(`
        INSERT INTO public.estimate_analytics_revisions (
          id, estimate_id, content_hash, renderer_version, snapshot, slides, created_at, last_granted_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $7)
        ON CONFLICT (estimate_id, content_hash, renderer_version) DO UPDATE
          SET last_granted_at = GREATEST(estimate_analytics_revisions.last_granted_at, EXCLUDED.last_granted_at)
        RETURNING *
      `, [randomUUID(), input.estimateId, input.contentHash, input.rendererVersion,
        JSON.stringify(input.snapshot), JSON.stringify(input.slides), now]);
      return mapRevision(rows[0]);
    });
  }

  async findRevision(estimateId: number, revisionId: string): Promise<EstimateAnalyticsRevision | null> {
    const { rows } = await this.pool.query<RevisionRow>(
      "SELECT * FROM public.estimate_analytics_revisions WHERE estimate_id = $1 AND id = $2", [estimateId, revisionId],
    );
    return rows[0] ? mapRevision(rows[0]) : null;
  }

  private async authorize(client: PoolClient, scope: GrantScope, now: Date) {
    if (scope.expiresAt <= now.getTime()) return null;
    // Take the same lock order as an estimate update followed by its gate trigger.
    const { rows: estimates } = await client.query<{ access_code: string | null }>(
      "SELECT access_code FROM public.estimates WHERE id = $1 FOR SHARE", [scope.estimateId],
    );
    if (!estimates[0] || !scope.gateMatches(estimates[0].access_code)) return null;
    const { rows } = await client.query<Pick<RevisionRow, "slides" | "gate_version">>(`
      SELECT slides, gate_version FROM public.estimate_analytics_revisions
      WHERE estimate_id = $1 AND id = $2 AND renderer_version = ANY($3::text[]) FOR SHARE
    `, [scope.estimateId, scope.revisionId, ESTIMATE_ANALYTICS_SUPPORTED_RENDERERS]);
    const revision = rows[0];
    return revision && revision.gate_version === scope.gateVersion && revision.slides.length > 0 ? revision.slides : null;
  }

  async admitSession(scope: GrantScope, input: EstimateAnalyticsSessionInput, now: Date) {
    return this.transaction(async (client) => {
      if (input.revisionId !== scope.revisionId || !await this.authorize(client, scope, now)) return null;
      const expiresAt = new Date(Math.min(scope.expiresAt, now.getTime() + ESTIMATE_ANALYTICS_SESSION_MS));
      const { rows: inserted } = await client.query<SessionRow>(`
        INSERT INTO public.estimate_analytics_sessions (
          id, estimate_id, revision_id, client_session_id, browser_id, language, viewport_width,
          viewport_height, device, started_at, expires_at, last_event_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$10)
        ON CONFLICT (estimate_id, client_session_id) DO NOTHING
        RETURNING id, started_at, expires_at, revision_id, browser_id
      `, [randomUUID(), scope.estimateId, scope.revisionId, input.clientSessionId, input.browserId,
        input.language, input.viewportWidth, input.viewportHeight, analyticsDeviceForWidth(input.viewportWidth), now, expiresAt]);
      const existing = inserted[0] ?? (await client.query<SessionRow>(`
        SELECT id, started_at, expires_at, revision_id, browser_id FROM public.estimate_analytics_sessions
        WHERE estimate_id = $1 AND client_session_id = $2
      `, [scope.estimateId, input.clientSessionId])).rows[0];
      if (!existing || existing.revision_id !== scope.revisionId || existing.browser_id !== input.browserId || existing.expires_at <= now) return null;
      return { sessionId: existing.id, startedAt: existing.started_at.toISOString(), expiresAt: existing.expires_at.toISOString() };
    });
  }

  async appendBatch(scope: GrantScope, input: EstimateAnalyticsBatch, now: Date) {
    return this.transaction(async (client) => {
      if (scope.revisionId !== input.revisionId) return null;
      const slides = await this.authorize(client, scope, now);
      if (!slides) return null;
      const { rows: [session] } = await client.query<SessionRow>(`
        SELECT * FROM public.estimate_analytics_sessions
        WHERE id = $1 AND estimate_id = $2 AND revision_id = $3 FOR UPDATE
      `, [input.sessionId, scope.estimateId, scope.revisionId]);
      if (!session || session.expires_at <= now) return null;

      const { rows: stored } = await client.query<{ event_id: string }>(`
        SELECT event_id FROM public.estimate_analytics_events
        WHERE session_id = $1 AND event_id = ANY($2::uuid[])
      `, [session.id, input.events.map((event) => event.id)]);
      const { state, accepted, duplicates } = acceptSessionEvents({
        prior: {
          openedAt: session.opened_at, activeSeconds: session.active_seconds,
          heartbeatOffsetMs: session.heartbeat_offset_ms, dwellOffsets: session.dwell_offsets,
        },
        events: input.events,
        alreadyAccepted: new Set(stored.map((row) => row.event_id)),
        slideKeys: new Set(slides.map((slide) => slide.key)),
        elapsedMs: Math.max(0, now.getTime() - session.started_at.getTime()),
        now,
      });
      if (!accepted.length) return { accepted: 0, duplicates };
      const opening = accepted.find((event) => event.type === "open");
      await client.query(`
        WITH inserted AS (
          INSERT INTO public.estimate_analytics_events (
            session_id, event_id, type, received_at, offset_ms, slide_key, language, viewport_width, viewport_height,
            device, seconds, target, scroll_pct, x_pct, y_px, content_width, content_height
          )
          SELECT $1, event_id, type, $2, offset_ms, slide_key, language, viewport_width, viewport_height,
            device, seconds, target, scroll_pct, x_pct, y_px, content_width, content_height
          FROM jsonb_to_recordset($3::jsonb) AS event(
            event_id uuid, type text, offset_ms integer, slide_key text, language text,
            viewport_width smallint, viewport_height smallint, device text, seconds smallint, target text,
            scroll_pct smallint, x_pct double precision, y_px double precision, content_width integer, content_height integer
          )
          RETURNING type, language, device, viewport_width, viewport_height, seconds, target, received_at
        )
        INSERT INTO public.estimate_analytics_daily (
          estimate_id, revision_id, day, language, device, viewport_width, viewport_height, opens, active_seconds,
          reference_clicks, price_dwell_seconds, last_open_at
        )
        SELECT $4, $5, $6::date, language, device, viewport_width, viewport_height,
          count(*) FILTER (WHERE type = 'open'), COALESCE(sum(seconds) FILTER (WHERE type = 'heartbeat'), 0),
          count(*) FILTER (WHERE type = 'click' AND target = 'reference'),
          COALESCE(sum(seconds) FILTER (WHERE type = 'dwell' AND target = 'price'), 0),
          max(received_at) FILTER (WHERE type = 'open')
        FROM inserted
        WHERE type IN ('open', 'heartbeat') OR (type = 'dwell' AND target = 'price') OR (type = 'click' AND target = 'reference')
        GROUP BY language, device, viewport_width, viewport_height
        ON CONFLICT (estimate_id, day, revision_id, language, device, viewport_width, viewport_height) DO UPDATE
          SET opens = estimate_analytics_daily.opens + EXCLUDED.opens,
            active_seconds = estimate_analytics_daily.active_seconds + EXCLUDED.active_seconds,
            reference_clicks = estimate_analytics_daily.reference_clicks + EXCLUDED.reference_clicks,
            price_dwell_seconds = estimate_analytics_daily.price_dwell_seconds + EXCLUDED.price_dwell_seconds,
            last_open_at = GREATEST(estimate_analytics_daily.last_open_at, EXCLUDED.last_open_at)
      `, [session.id, now, JSON.stringify(accepted.map(eventRecord)), scope.estimateId, scope.revisionId,
        state.openedAt?.toISOString().slice(0, 10)]);
      await client.query(`
        UPDATE public.estimate_analytics_sessions
        SET opened_at = $2, last_event_at = GREATEST(last_event_at, $3), active_seconds = $4,
          heartbeat_offset_ms = $5, dwell_offsets = $6,
          language = COALESCE($7, language), viewport_width = COALESCE($8, viewport_width),
          viewport_height = COALESCE($9, viewport_height), device = COALESCE($10, device)
        WHERE id = $1
      `, [session.id, state.openedAt, now, state.activeSeconds, state.heartbeatOffsetMs, JSON.stringify(state.dwellOffsets),
        opening?.language ?? null, opening?.viewportWidth ?? null, opening?.viewportHeight ?? null,
        opening ? analyticsDeviceForWidth(opening.viewportWidth) : null]);
      return { accepted: accepted.length, duplicates };
    });
  }

  async prune(now: Date): Promise<void> {
    const cutoff = new Date(now.getTime() - ESTIMATE_ANALYTICS_RETENTION_DAYS * 86_400_000);
    await this.transaction(async (client) => {
      const { rows: [lock] } = await client.query<{ locked: boolean }>(
        "SELECT pg_try_advisory_xact_lock(81000317) AS locked",
      );
      if (!lock?.locked) return;
      await client.query(`
        DELETE FROM public.estimate_analytics_sessions WHERE id IN (
          SELECT id FROM public.estimate_analytics_sessions WHERE started_at < $1 ORDER BY started_at LIMIT 1000
        )
      `, [cutoff]);
      await client.query(`
        DELETE FROM public.estimate_analytics_revisions r WHERE r.id IN (
          SELECT id FROM public.estimate_analytics_revisions candidate
          WHERE candidate.last_granted_at < $1 AND NOT EXISTS (
            SELECT 1 FROM public.estimate_analytics_sessions s WHERE s.revision_id = candidate.id
          ) ORDER BY last_granted_at LIMIT 500
        )
      `, [cutoff]);
    });
  }
}
