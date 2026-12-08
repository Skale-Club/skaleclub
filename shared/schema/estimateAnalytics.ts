import { date, doublePrecision, index, integer, jsonb, pgTable, primaryKey, smallint, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { AnalyticsDevice, AnalyticsLanguage, AnalyticsSlide, EstimateAnalyticsEventType, EstimateAnalyticsSnapshot } from "../estimate-analytics.js";
import { estimates } from "./estimates.js";

export const estimateAnalyticsRevisions = pgTable("estimate_analytics_revisions", {
  id: uuid("id").primaryKey(),
  estimateId: integer("estimate_id").notNull().references(() => estimates.id, { onDelete: "cascade" }),
  contentHash: text("content_hash").notNull(),
  rendererVersion: text("renderer_version").notNull(),
  snapshot: jsonb("snapshot").$type<EstimateAnalyticsSnapshot>().notNull(),
  slides: jsonb("slides").$type<AnalyticsSlide[]>().notNull(),
  gateVersion: integer("gate_version").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  lastGrantedAt: timestamp("last_granted_at", { withTimezone: true }).notNull(),
}, (t) => [
  uniqueIndex("estimate_analytics_revision_content_uidx").on(t.estimateId, t.contentHash, t.rendererVersion),
  index("estimate_analytics_revision_granted_idx").on(t.lastGrantedAt),
]);

export const estimateAnalyticsSessions = pgTable("estimate_analytics_sessions", {
  id: uuid("id").primaryKey(),
  estimateId: integer("estimate_id").notNull().references(() => estimates.id, { onDelete: "cascade" }),
  revisionId: uuid("revision_id").notNull().references(() => estimateAnalyticsRevisions.id, { onDelete: "cascade" }),
  clientSessionId: uuid("client_session_id").notNull(),
  browserId: uuid("browser_id").notNull(),
  language: text("language").$type<AnalyticsLanguage>().notNull(),
  viewportWidth: smallint("viewport_width").notNull(),
  viewportHeight: smallint("viewport_height").notNull(),
  device: text("device").$type<AnalyticsDevice>().notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  openedAt: timestamp("opened_at", { withTimezone: true }),
  lastEventAt: timestamp("last_event_at", { withTimezone: true }).notNull(),
  activeSeconds: integer("active_seconds").notNull().default(0),
  heartbeatOffsetMs: integer("heartbeat_offset_ms").notNull().default(0),
  dwellOffsets: jsonb("dwell_offsets").$type<Partial<Record<"body" | "price" | "reference", number>>>().notNull().default({}),
}, (t) => [
  uniqueIndex("estimate_analytics_session_mount_uidx").on(t.estimateId, t.clientSessionId),
  index("estimate_analytics_session_visit_idx").on(t.estimateId, t.openedAt.desc(), t.id.desc()),
  index("estimate_analytics_session_revision_idx").on(t.revisionId),
  index("estimate_analytics_session_retention_idx").on(t.startedAt),
]);

export const estimateAnalyticsEvents = pgTable("estimate_analytics_events", {
  sessionId: uuid("session_id").notNull().references(() => estimateAnalyticsSessions.id, { onDelete: "cascade" }),
  eventId: uuid("event_id").notNull(),
  type: text("type").$type<EstimateAnalyticsEventType>().notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull(),
  offsetMs: integer("offset_ms").notNull(),
  slideKey: text("slide_key").notNull(),
  language: text("language").$type<AnalyticsLanguage>().notNull(),
  viewportWidth: smallint("viewport_width").notNull(),
  viewportHeight: smallint("viewport_height").notNull(),
  device: text("device").$type<AnalyticsDevice>().notNull(),
  seconds: smallint("seconds"),
  target: text("target"),
  scrollPct: smallint("scroll_pct"),
  xPct: doublePrecision("x_pct"),
  yPx: doublePrecision("y_px"),
  contentWidth: integer("content_width"),
  contentHeight: integer("content_height"),
}, (t) => [
  primaryKey({ columns: [t.sessionId, t.eventId] }),
  uniqueIndex("estimate_analytics_one_open_uidx").on(t.sessionId).where(sql`${t.type} = 'open'`),
  index("estimate_analytics_event_detail_idx").on(t.sessionId, t.type, t.slideKey),
]);

export const estimateAnalyticsDaily = pgTable("estimate_analytics_daily", {
  estimateId: integer("estimate_id").notNull().references(() => estimates.id, { onDelete: "cascade" }),
  // Kept after a snapshot expires. Daily rows contain no visit or browser identity.
  revisionId: uuid("revision_id").notNull(),
  day: date("day").notNull(),
  language: text("language").$type<AnalyticsLanguage>().notNull(),
  device: text("device").$type<AnalyticsDevice>().notNull(),
  viewportWidth: smallint("viewport_width").notNull(),
  viewportHeight: smallint("viewport_height").notNull(),
  opens: integer("opens").notNull().default(0),
  activeSeconds: integer("active_seconds").notNull().default(0),
  referenceClicks: integer("reference_clicks").notNull().default(0),
  priceDwellSeconds: integer("price_dwell_seconds").notNull().default(0),
  lastOpenAt: timestamp("last_open_at", { withTimezone: true }),
}, (t) => [
  primaryKey({ columns: [t.estimateId, t.day, t.revisionId, t.language, t.device, t.viewportWidth, t.viewportHeight] }),
]);
