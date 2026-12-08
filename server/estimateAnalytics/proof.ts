import { createHmac, timingSafeEqual } from "node:crypto";
import type { Request } from "express";
import { analyticsUuidSchema } from "#shared/estimate-analytics.js";

export function analyticsEnabledForEstimate(estimateId: number, env = process.env): boolean {
  return env.ESTIMATE_ANALYTICS_ENABLED === "true" &&
    Boolean(env.SESSION_SECRET?.trim()) &&
    (env.ESTIMATE_ANALYTICS_ESTIMATE_IDS ?? "").split(",").some((part) => part.trim() === String(estimateId));
}

export function analyticsGateHash(secret: string, estimateId: number, accessCode: string | null): string {
  return createHmac("sha256", secret).update(JSON.stringify(["estimate-gate", estimateId, accessCode || null])).digest("base64url");
}

export interface AnalyticsGrant {
  estimateId: number;
  revisionId: string | null;
  gateHash: string;
  gateVersion: number;
  expiresAt: number;
}

function signature(secret: string, body: string): Buffer {
  return createHmac("sha256", secret).update(`estimate-analytics-grant.${body}`).digest();
}

export function signAnalyticsGrant(secret: string, grant: AnalyticsGrant): string {
  const body = Buffer.from(JSON.stringify({ ...grant, revisionId: grant.revisionId?.toLowerCase() ?? null })).toString("base64url");
  return `${body}.${signature(secret, body).toString("base64url")}`;
}

export function verifyAnalyticsGrant(secret: string, value: string | undefined, now: number): AnalyticsGrant | null {
  if (!value || value.length > 1024 || !secret) return null;
  const parts = value.split(".");
  if (parts.length !== 2 || parts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))) return null;
  const [body, encoded] = parts;
  const expected = signature(secret, body);
  const supplied = Buffer.from(encoded, "base64url");
  if (supplied.length !== expected.length || supplied.toString("base64url") !== encoded || !timingSafeEqual(supplied, expected)) return null;
  try {
    const grant = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as AnalyticsGrant;
    if (!grant || !Number.isSafeInteger(grant.estimateId) || grant.estimateId <= 0 ||
      typeof grant.gateHash !== "string" || !Number.isSafeInteger(grant.gateVersion) || grant.gateVersion < 0 ||
      !Number.isSafeInteger(grant.expiresAt) || grant.expiresAt <= now) return null;
    if (grant.revisionId === null) return grant;
    const revisionId = analyticsUuidSchema.safeParse(grant.revisionId);
    return revisionId.success ? { ...grant, revisionId: revisionId.data } : null;
  } catch {
    return null;
  }
}

export function analyticsCookieName(revisionId: string | null): string {
  return revisionId ? `estimate_grant_${revisionId.toLowerCase().replaceAll("-", "")}` : "estimate_legacy_unlock";
}

export function analyticsCookiePath(slug: string, revisionId: string | null): string {
  return `/api/estimates/slug/${encodeURIComponent(slug)}/${revisionId ? "analytics" : "view"}`;
}

export function readEstimateCookie(req: Request, name: string): string | undefined {
  for (const pair of (req.get("cookie") ?? "").split(";")) {
    const [key, value] = pair.trim().split("=", 2);
    if (key === name) return value;
  }
}

export function isEstimateAnalyticsOrigin(req: Request): boolean {
  const origin = req.get("origin");
  if (!origin || req.get("sec-fetch-site") === "cross-site") return false;
  return origin === `${req.protocol}://${req.get("host")}`;
}

export function isExcludedEstimateRequest(req: Request): boolean {
  const userAgent = req.get("user-agent") ?? "";
  return Object.hasOwn(req.query, "preview") || req.query.slides === "1" ||
    /bot\b|crawler|spider|slackbot|facebookexternalhit|headless|fetcher|preview|curl\//i.test(userAgent) ||
    !userAgent ||
    req.get("sec-purpose")?.includes("prefetch") === true ||
    req.get("purpose")?.includes("prefetch") === true;
}
