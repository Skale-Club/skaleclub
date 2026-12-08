import type { Request, Response } from "express";
import type { Estimate } from "#shared/schema.js";
import {
  ESTIMATE_ANALYTICS_RENDERER_VERSION, ESTIMATE_ANALYTICS_SCHEMA_VERSION, ESTIMATE_ANALYTICS_SESSION_MS,
  type AnalyticsBranding, type EstimateAnalyticsDescriptor,
} from "#shared/estimate-analytics.js";
import { createEstimateRevision } from "./identity.js";
import {
  analyticsCookieName, analyticsCookiePath, analyticsEnabledForEstimate, analyticsGateHash,
  isEstimateAnalyticsOrigin, isExcludedEstimateRequest, readEstimateCookie, signAnalyticsGrant, verifyAnalyticsGrant,
  type AnalyticsGrant,
} from "./proof.js";
import type { EstimateAnalyticsStore, GrantScope } from "./store.js";

const PREPARATION_BUDGET_MS = 1_250;

export interface EstimateAnalyticsAccessDependencies {
  store: EstimateAnalyticsStore;
  findEstimate(slug: string): Promise<Estimate | undefined>;
  branding(): Promise<AnalyticsBranding>;
  isAdmin(userId: string): Promise<boolean>;
  env?(): NodeJS.ProcessEnv;
  now?(): Date;
}

export function createEstimateAnalyticsAccess(deps: EstimateAnalyticsAccessDependencies) {
  const env = deps.env ?? (() => process.env);
  const now = deps.now ?? (() => new Date());

  async function excluded(req: Request): Promise<boolean> {
    if (isExcludedEstimateRequest(req)) return true;
    const userId = (req.session as { userId?: unknown } | undefined)?.userId;
    return typeof userId === "string" && await deps.isAdmin(userId);
  }

  function setGrantCookie(res: Response, slug: string, secret: string, grant: AnalyticsGrant) {
    res.cookie(analyticsCookieName(grant.revisionId), signAnalyticsGrant(secret, grant), {
      httpOnly: true, secure: env().NODE_ENV === "production", sameSite: "strict",
      path: analyticsCookiePath(slug, grant.revisionId), expires: new Date(grant.expiresAt),
    });
  }

  function legacyGateHash(secret: string, estimate: Estimate) {
    return analyticsGateHash(secret, estimate.id, JSON.stringify([estimate.accessCode, estimate.updatedAt?.toISOString()]));
  }

  async function prepare(req: Request, res: Response, estimate: Estimate, gateVerified = false): Promise<EstimateAnalyticsDescriptor | undefined> {
    const settings = env();
    if ((estimate.accessCode && !gateVerified) || !analyticsEnabledForEstimate(estimate.id, settings)) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const revision = await Promise.race([
        (async () => {
          if (await excluded(req)) return;
          return deps.store.prepareRevision({
            estimateId: estimate.id, rendererVersion: ESTIMATE_ANALYTICS_RENDERER_VERSION,
            ...createEstimateRevision(estimate, await deps.branding()),
          }, now());
        })(),
        new Promise<undefined>((resolve) => { timer = setTimeout(resolve, PREPARATION_BUDGET_MS); }),
      ]);
      if (!revision) return;
      const expiresAt = now().getTime() + ESTIMATE_ANALYTICS_SESSION_MS;
      const secret = settings.SESSION_SECRET!;
      setGrantCookie(res, estimate.slug, secret, {
        estimateId: estimate.id, revisionId: revision.id,
        gateHash: analyticsGateHash(secret, estimate.id, estimate.accessCode),
        gateVersion: revision.gateVersion, expiresAt,
      });
      return {
        schemaVersion: ESTIMATE_ANALYTICS_SCHEMA_VERSION,
        rendererVersion: ESTIMATE_ANALYTICS_RENDERER_VERSION,
        revisionId: revision.id,
        expiresAt: new Date(expiresAt).toISOString(),
        slides: revision.slides,
        branding: revision.snapshot.branding,
        copy: revision.snapshot.copy,
      };
    } catch {
      // Analytics preparation can fail independently of serving the proposal.
      return undefined;
    } finally {
      clearTimeout(timer);
    }
  }

  /** Compatibility for the existing gated viewer while older bundles remain cached. */
  async function grantLegacyAfterUnlock(req: Request, res: Response, estimate: Estimate): Promise<void> {
    const secret = env().SESSION_SECRET;
    if (!secret || !estimate.accessCode) return;
    try {
      if (await excluded(req)) return;
      setGrantCookie(res, estimate.slug, secret, {
        estimateId: estimate.id, revisionId: null, gateVersion: 0,
        gateHash: legacyGateHash(secret, estimate),
        expiresAt: now().getTime() + 60_000,
      });
    } catch {
      // The access-code response is independent of view-count availability.
    }
  }

  async function allowLegacy(req: Request, estimate: Estimate): Promise<boolean> {
    if (await excluded(req)) return false;
    if (!estimate.accessCode) return true;
    const secret = env().SESSION_SECRET;
    if (!secret || !isEstimateAnalyticsOrigin(req)) return false;
    const grant = verifyAnalyticsGrant(secret, readEstimateCookie(req, analyticsCookieName(null)), now().getTime());
    return grant?.revisionId === null && grant.estimateId === estimate.id && grant.gateHash === legacyGateHash(secret, estimate);
  }

  async function authenticate(req: Request, slug: string, revisionId: string): Promise<GrantScope | null> {
    const settings = env();
    const secret = settings.SESSION_SECRET;
    if (!secret || settings.ESTIMATE_ANALYTICS_ENABLED !== "true" ||
      !isEstimateAnalyticsOrigin(req) || isExcludedEstimateRequest(req)) return null;
    const grant = verifyAnalyticsGrant(secret, readEstimateCookie(req, analyticsCookieName(revisionId)), now().getTime());
    if (!grant || grant.revisionId !== revisionId || !analyticsEnabledForEstimate(grant.estimateId, settings)) return null;
    const estimate = await deps.findEstimate(slug);
    if (!estimate || estimate.id !== grant.estimateId || await excluded(req)) return null;
    const gateMatches = (accessCode: string | null) => grant.gateHash === analyticsGateHash(secret, estimate.id, accessCode);
    if (!gateMatches(estimate.accessCode)) return null;
    return { estimateId: estimate.id, revisionId, gateVersion: grant.gateVersion, expiresAt: grant.expiresAt, gateMatches };
  }

  return { prepare, grantLegacyAfterUnlock, allowLegacy, authenticate };
}
