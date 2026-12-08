import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import express from 'express';
import { chromium, firefox, webkit, type BrowserType } from 'playwright';
import { createEstimatesHarness } from '../server/routes/__tests__/helpers/estimatesHarness.js';
import { listen } from '../server/routes/__tests__/helpers/whiteboardsHarness.js';
import { createEstimateRevision } from '../server/estimateAnalytics/identity.js';
import { fakeBranding, fakeEstimate, fakeService } from '../server/estimateAnalytics/__tests__/fixtures.js';
import { ESTIMATE_ANALYTICS_RENDERER_VERSION, estimateAnalyticsBatchSchema, estimateAnalyticsSessionSchema, type EstimateAnalyticsEvent, type EstimateAnalyticsHeatmapResponse, type EstimateAnalyticsSummaryResponse } from '#shared/estimate-analytics.js';

const engines: Record<string, BrowserType> = { chromium, firefox, webkit };
for (const engine of (process.env.E2E_BROWSERS || 'chromium').split(',')) {
  test(`proposal analytics collects qualified events and renders private historical maps (${engine})`, { timeout: 120_000 }, async () => {
    const harness = createEstimatesHarness();
    const estimate = fakeEstimate({ accessCode: null, note: null, services: [fakeService({ trackingId: randomUUID(), title: 'Archived website scope', reference: { url: 'https://example.test/reference', title: 'Example website' } })], thumbnailUrl: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>', thumbnailSignature: 'fake' });
    harness.rows.set(estimate.id, estimate);
    const revision = createEstimateRevision(estimate, fakeBranding);
    const revisionId = randomUUID(); const sessionId = randomUUID();
    const events = new Map<string, EstimateAnalyticsEvent>();
    const filters: string[] = [];
    let legacy = 0; let sessions = 0; let descriptorEnabled = true;
    const app = express();
    app.use(express.json());
    app.get(`/api/estimates/slug/${estimate.slug}`, (req, res) => res.json({ ...estimate, accessCode: undefined, hasAccessCode: false,
      ...(!Object.hasOwn(req.query, 'preview') && descriptorEnabled ? { analytics: { schemaVersion: 1, rendererVersion: ESTIMATE_ANALYTICS_RENDERER_VERSION, revisionId, expiresAt: new Date(Date.now() + 3_600_000).toISOString(), slides: revision.slides, branding: fakeBranding, copy: revision.snapshot.copy } } : {}) }));
    app.post(`/api/estimates/slug/${estimate.slug}/view`, (_req, res) => { legacy++; res.sendStatus(204); });
    app.post(`/api/estimates/slug/${estimate.slug}/analytics/session`, (req, res) => {
      assert.equal(estimateAnalyticsSessionSchema.safeParse(req.body).success, true);
      sessions++;
      res.json({ sessionId, startedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 3_600_000).toISOString() });
    });
    app.post(`/api/estimates/slug/${estimate.slug}/analytics/events`, (req, res) => {
      const batch = estimateAnalyticsBatchSchema.parse(req.body);
      for (const event of batch.events) events.set(event.id, event);
      res.json({ accepted: batch.events.length, duplicates: 0 });
    });
    const slideKey = revision.slides[2].key;
    const reading = { revisionId, slideKey, visitedSessions: 1, activeSeconds: 12, priceDwellSeconds: 5, referenceDwellSeconds: 3, bodyDwellSeconds: 12, referenceClicks: 1 };
    const savedRevision = { revisionId, rendererVersion: ESTIMATE_ANALYTICS_RENDERER_VERSION, createdAt: new Date().toISOString(), slides: revision.slides };
    app.get(`/api/estimates/${estimate.id}/analytics`, (req, res) => {
      filters.push(req.url);
      const result: EstimateAnalyticsSummaryResponse = { available: true, range: { from: '2026-12-01', to: '2026-12-07' }, revisions: [savedRevision], perSlide: [reading], summary: { countBasis: req.query.device ? 'event_participation' : 'qualified_opens', legacyOpens: 7, legacyLastViewedAt: null, qualifiedOpens: 1, lifetimeQualifiedOpens: 1, uniqueVisitors: 1, totalActiveSeconds: 12, lastViewedAt: new Date().toISOString(), referenceClicks: 1, deviceSplit: { mobile: 1, tablet: 0, desktop: 0 }, interest: { level: 'warm', reasons: ['reference_click'] } } };
      res.json(result);
    });
    app.get(`/api/estimates/${estimate.id}/analytics/sessions`, (_req, res) => res.json({ sessions: [{ sessionId, visitorLabel: 'Browser abc123', revisionId, openedAt: new Date().toISOString(), lastEventAt: new Date().toISOString(), activeSeconds: 12, device: 'mobile', language: 'en', visitedSlides: 2, referenceClicks: 1 }], nextCursor: null }));
    app.get(`/api/estimates/${estimate.id}/analytics/revisions/${revisionId}`, (_req, res) => res.json({ ...savedRevision, snapshot: revision.snapshot }));
    app.get(`/api/estimates/${estimate.id}/analytics/heatmap`, (req, res) => {
      const selected = req.query.slideKey as string;
      const click = [...events.values()].find((event): event is Extract<EstimateAnalyticsEvent, { type: 'click' }> => event.type === 'click' && event.slideKey === selected);
      const points = click ? [{ slideKey: click.slideKey, xPct: click.xPct, yPx: click.yPx, contentWidth: click.contentWidth, contentHeight: click.contentHeight, target: click.target, viewportWidth: click.viewportWidth, viewportHeight: click.viewportHeight, language: click.language }] : [];
      const result: EstimateAnalyticsHeatmapResponse = { points, sampledCount: points.length, totalClicks: points.length, attention: [{ ...reading, slideKey: selected }], viewportWidths: [390], viewports: [{ width: 390, height: 844 }] };
      res.json(result);
    });
    app.use(harness.app);
    app.all(/^\/api\//, (_req, res) => res.json([]));
    app.use(express.static(path.resolve('dist/public'), { index: false }));
    app.get(/.*/, (_req, res) => res.sendFile(path.resolve('dist/public/index.html')));
    const { server, baseUrl } = await listen(app);
    const browser = await engines[engine].launch();
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
      await page.goto(`${baseUrl}/e/${estimate.slug}#3`);
      const screen = page.getByTestId('estimate-screen-slide');
      await screen.getByRole('heading', { name: 'Archived website scope' }).waitFor();
      await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('[data-analytics-slide-index]')!).opacity) === 1);
      await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
      // Cross the normal qualification and flush boundaries while printing.
      await page.waitForTimeout(5_500);
      assert.equal([...events.values()].filter(event => event.type === 'open').length, 0, 'print preview is not a qualified reading visit');
      await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
      // Periodic delivery is the main path; the two-second qualification excludes previews and quick bounces.
      await assert.doesNotReject(() => page.waitForResponse(response => response.url().endsWith('/analytics/events') && response.ok(), { timeout: 15_000 }));
      assert.equal([...events.values()].filter(event => event.type === 'open').length, 1);
      assert.equal(legacy, 0, 'a detailed viewer does not also POST a legacy view');
      await page.evaluate(() => document.fonts.ready);
      await Promise.all([page.waitForResponse(response => response.url().endsWith('/analytics/events') && response.request().postData()?.includes('"type":"click"') === true && response.ok()), screen.getByRole('heading', { name: 'Archived website scope' }).click()]);
      await Promise.all([page.waitForResponse(response => response.url().endsWith('/analytics/events') && response.request().postData()?.includes('"type":"heartbeat"') === true && response.ok()), page.evaluate(() => window.dispatchEvent(new Event('pagehide')))]);
      assert.ok([...events.values()].some(event => event.type === 'click' && event.slideKey === slideKey));
      assert.ok([...events.values()].some(event => event.type === 'heartbeat'));
      const beforePreview = sessions;
      await page.goto(`${baseUrl}/e/${estimate.slug}?preview=1#2`);
      await screen.getByRole('heading', { name: 'We help businesses grow smarter.' }).waitFor();
      assert.equal(sessions, beforePreview);
      assert.equal(legacy, 0);

      // Background revalidation cannot change the counting method of this mount.
      descriptorEnabled = false;
      await Promise.all([page.waitForResponse(response => response.url().endsWith('/view')), page.goto(`${baseUrl}/e/${estimate.slug}#3`)]);
      const legacyBeforeRefetch = legacy;
      descriptorEnabled = true;
      await Promise.all([page.waitForResponse(response => response.url().endsWith(`/api/estimates/slug/${estimate.slug}`)), page.evaluate(() => {
        Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
        document.dispatchEvent(new Event('visibilitychange'));
        Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
        document.dispatchEvent(new Event('visibilitychange'));
      })]);
      await page.evaluate(() => { window.location.hash = '#1'; });
      await screen.getByText('Demo Studio', { exact: true }).waitFor();
      assert.equal(sessions, beforePreview, 'a legacy mount stays legacy when a later refetch supplies analytics');
      assert.equal(legacy, legacyBeforeRefetch);

      const admin = await browser.newPage({ viewport: { width: 1440, height: 950 }, extraHTTPHeaders: { 'x-test-admin': '1' } });
      admin.on('pageerror', error => errors.push(error.message));
      await admin.goto(`${baseUrl}/admin/estimates`);
      await admin.getByRole('button', { name: 'Proposal analytics', exact: true }).click();
      const panel = admin.getByTestId('estimate-analytics-sheet');
      await panel.getByText('Qualified visits', { exact: true }).waitFor();
      await Promise.all([admin.waitForResponse(response => response.url().includes('/analytics?') && response.url().includes('device=mobile')), panel.getByLabel('Device', { exact: true }).selectOption('mobile')]);
      assert.ok(filters.some(url => url.includes('device=mobile')));
      await panel.getByRole('tab', { name: 'Visit history' }).click();
      await panel.getByText('Browser abc123', { exact: true }).waitFor();
      await panel.getByRole('tab', { name: 'Maps' }).click();
      await panel.getByLabel('Slide', { exact: true }).selectOption(slideKey);
      const map = panel.getByTestId('estimate-analytics-map');
      await map.waitFor();
      const archived = map.locator('iframe').contentFrame();
      await archived.getByRole('heading', { name: 'Archived website scope', includeHidden: true }).waitFor();
      assert.equal(await archived.locator('canvas').count(), 1);
      assert.equal(await archived.locator('script').count(), 0);
      await map.getByText('Drawn / sampled clicks: 1 / 1', { exact: true }).waitFor();
      const counts = { sessions, legacy };
      await panel.getByRole('button', { name: 'Attention', exact: true }).click();
      await panel.getByText('Content: 12s', { exact: false }).waitFor();
      assert.deepEqual({ sessions, legacy }, counts, 'historical previews never create visits');
      await admin.setViewportSize({ width: 390, height: 844 });
      await panel.waitFor();
      assert.ok((await panel.boundingBox())!.width <= 390);
      if (process.env.CI || process.env.E2E_SCREENSHOTS) {
        await mkdir('artifacts/estimate-ui', { recursive: true });
        await admin.screenshot({ path: `artifacts/estimate-ui/${engine}-analytics-mobile.png` });
      }
      assert.deepEqual(errors, []);
      await admin.close();
    } finally { await browser.close(); await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
  });
}
