import { partialUpdateSchema } from "#shared/partial-update-schema.js";
import { routeParam } from "../lib/routeParam.js";
import type { Express, Request, Response } from "express";
import { z } from "zod";
import { storage } from "../storage.js";
import {
  insertBlogSettingsSchema,
  insertBlogRssSourceSchema,
  blogRssItemStatusSchema,
} from "#shared/schema.js";
import { BlogGenerator, runPreview } from "../lib/blog-generator.js";
import { resolveOpenRouterKey } from "../lib/blog-openrouter.js";
import { fetchAllRssSources } from "../blog/rss-fetcher.js";
import { sanitizeBlogHtml, slugifyTitle } from "../blog/content-validator.js";
import { nextScheduledRun } from "#shared/blog-schedule.js";
import { parseTelegramTarget } from "#shared/blog-contract.js";
import { requireAdmin, isAuthorizedCronRequest } from "./_shared.js";
import { rateLimitMiddleware } from "../lib/rateLimit.js";
import { recordJobHeartbeat } from "../lib/jobHeartbeat.js";
import { approveBlogPost, rejectBlogPost } from "../blog/approval.js";
import {
  allowedCallbackChatIds,
  newWebhookSecret,
  parseBlogCallbackData,
  resolveApprovalsBotToken,
  resolveApprovalsChatIds,
  webhookSecretMatches,
  webhookUrl,
} from "../blog/telegram-approvals.js";
import {
  answerCallbackQuery,
  deleteTelegramWebhook,
  editMessageReplyMarkup,
  getTelegramWebhookInfo,
  setTelegramWebhook,
} from "../integrations/telegram.js";

const BLOG_SETTINGS_DEFAULTS = {
  enabled: false,
  postsPerDay: 0,
  seoKeywords: "",
  enableTrendAnalysis: false,
  promptStyle: "",
  systemPrompt: "",
  autoPublish: false,
  rssEnabled: true,
  postingHour: null as number | null,
  timezone: "America/Sao_Paulo",
  textModel: "",
  imageModel: "",
  lastRunAt: null,
  lockAcquiredAt: null,
};

// Skip reasons that mean "the run failed" rather than "nothing to do": the cron
// endpoint answers 503 for these so the scheduler and alerting notice.
// Callers MUST NOT retry a 503 from /api/blog/cron/generate: the run already
// spent an AI call, and a retry would generate and bill a second attempt. The
// next scheduled tick is the retry.
const CRON_FAILURE_REASONS = new Set<string>([
  "ai_timeout",
  "ai_empty_response",
  "not_configured",
  "invalid_html",
  "content_length_out_of_bounds",
]);

export function registerBlogAutomationRoutes(app: Express) {
  // BLOG-13: GET /api/blog/settings — safe defaults when no DB row.
  // Autopost port: admin-only now — the row carries the editorial system
  // prompt, which must not be publicly readable.
  app.get("/api/blog/settings", requireAdmin, async (_req, res) => {
    const row = await storage.getBlogSettings();
    const settings = row ?? BLOG_SETTINGS_DEFAULTS;
    // Computed from the SAME helper the cron gate uses (autoblog-parity SC-06),
    // so the time the panel promises is the time the job will actually fire.
    // null means no hour is pinned and the cadence still drifts — which is
    // precisely the state that has no predictable answer.
    const next = nextScheduledRun({
      now: new Date(),
      timeZone: settings.timezone || "UTC",
      postingHour: settings.postingHour ?? null,
      postsPerDay: settings.postsPerDay,
    });
    res.json({ ...settings, nextScheduledRunAt: next ? next.toISOString() : null });
  });

  // BLOG-13: PUT /api/blog/settings — admin-auth, upsert + return saved row
  // Omit lockAcquiredAt and lastRunAt so admin saves cannot corrupt lock or timing state (RESEARCH.md Pitfall 5)
  app.put("/api/blog/settings", requireAdmin, async (req, res) => {
    const parsed = insertBlogSettingsSchema
      .omit({ lockAcquiredAt: true, lastRunAt: true })
      .safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.issues[0].message });
    }
    // Autopost port gate: automation can only be enabled once an OpenRouter
    // key exists AND both blog models are picked.
    if (parsed.data.enabled) {
      const missing: string[] = [];
      if (!parsed.data.textModel?.trim()) missing.push("text model");
      if (!parsed.data.imageModel?.trim()) missing.push("image model");
      if (!(await resolveOpenRouterKey())) missing.push("OpenRouter API key (Integrations)");
      if (missing.length > 0) {
        return res.status(400).json({
          message: `Cannot enable automation — configure first: ${missing.join(", ")}.`,
        });
      }
    }
    const saved = await storage.upsertBlogSettings(parsed.data);
    res.json(saved);
  });

  // BLOG-14: POST /api/blog/generate — admin-auth, manual trigger
  // Skip results are 200 (not 4xx) per BLOG-14 requirement
  // Errors return { error } with 500 — structured response, not unhandled express-async-errors
  app.post("/api/blog/generate", requireAdmin, async (_req, res) => {
    try {
      const result = await BlogGenerator.generate({ manual: true });
      if (result.skipped) {
        return res.json({ skipped: result.skipped, reason: result.reason });
      }
      res.json({ jobId: result.jobId, postId: result.postId, post: result.post });
    } catch (err) {
      console.error("[blog-automation] POST /api/blog/generate failed:", err);
      res.status(500).json({ error: "Blog generation failed" });
    }
  });

  // BLOG-15: /api/blog/cron/generate — Bearer token auth (no session).
  // Registered for GET **and** POST: Vercel Cron invokes cron paths via GET.
  const cronGenerateHandler = async (req: Request, res: Response) => {
    if (!isAuthorizedCronRequest(req)) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    try {
      const result = await BlogGenerator.generate({ manual: false });
      if (result.skipped) {
        // Real failures must be visible to the scheduler (and to alerting), so
        // they are 503; deliberate no-ops (disabled, locked, ...) stay 200.
        if (CRON_FAILURE_REASONS.has(result.reason)) {
          await recordJobHeartbeat("blog-generate", `error:${result.reason}`);
          return res.status(503).json({ skipped: result.skipped, reason: result.reason });
        }
        await recordJobHeartbeat("blog-generate", `skipped:${result.reason}`);
        return res.json({ skipped: result.skipped, reason: result.reason });
      }
      await recordJobHeartbeat("blog-generate", `ok:post=${result.postId}`);
      res.json({ jobId: result.jobId, postId: result.postId });
    } catch (err) {
      console.error("[blog-automation] cron generate failed:", err);
      await recordJobHeartbeat("blog-generate", `error:${(err as Error).message}`);
      res.status(500).json({ error: "Blog generation failed" });
    }
  };
  app.post("/api/blog/cron/generate", cronGenerateHandler);
  app.get("/api/blog/cron/generate", cronGenerateHandler);

  // RSS-06: /api/blog/cron/fetch-rss — Bearer token auth, runs the RSS fetcher.
  // Registered for GET **and** POST: Vercel Cron invokes cron paths via GET.
  const cronFetchRssHandler = async (req: Request, res: Response) => {
    if (!isAuthorizedCronRequest(req)) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    try {
      const summary = await fetchAllRssSources();
      await recordJobHeartbeat("rss-sync", `ok:sources=${summary.sourcesProcessed} errors=${summary.errors.length}`);
      res.json(summary);
    } catch (err) {
      console.error("[blog-automation] cron fetch-rss failed:", err);
      await recordJobHeartbeat("rss-sync", `error:${(err as Error).message}`);
      res.status(500).json({ error: "RSS fetch failed" });
    }
  };
  app.post("/api/blog/cron/fetch-rss", cronFetchRssHandler);
  app.get("/api/blog/cron/fetch-rss", cronFetchRssHandler);

  // BLOG-19: GET /api/blog/jobs/latest — admin-auth, returns most recent job or null
  app.get("/api/blog/jobs/latest", requireAdmin, async (_req, res) => {
    const job = await storage.getLatestBlogGenerationJob();
    res.json(job ?? null);
  });

  // Phase 37 BLOG2-12: GET /api/blog/health — admin-auth, drives the red banner
  // in AutomationStatusBanners.tsx and the enable-gate in BlogAutomationPanel.
  // Autopost port: reports OpenRouter key + blog model configuration (no secrets).
  app.get("/api/blog/health", requireAdmin, async (_req, res) => {
    const openrouterKeyConfigured = Boolean(await resolveOpenRouterKey());
    const settings = await storage.getBlogSettings();
    const textModelConfigured = Boolean(settings?.textModel?.trim());
    const imageModelConfigured = Boolean(settings?.imageModel?.trim());
    res.json({
      openrouterKeyConfigured,
      textModelConfigured,
      imageModelConfigured,
      configured: openrouterKeyConfigured && textModelConfigured && imageModelConfigured,
    });
  });

  // ========================================================================
  // Phase 37 — Admin RSS Sources CRUD (BLOG2-07)
  // ========================================================================

  // GET /api/blog/rss-sources — list all sources
  app.get("/api/blog/rss-sources", requireAdmin, async (_req, res) => {
    const rows = await storage.listRssSources();
    res.json(rows);
  });

  // POST /api/blog/rss-sources — create new source
  app.post("/api/blog/rss-sources", requireAdmin, async (req, res) => {
    const parsed = insertBlogRssSourceSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.issues[0].message });
    }
    const created = await storage.createRssSource(parsed.data);
    res.status(201).json(created);
  });

  // PATCH /api/blog/rss-sources/:id — partial update (name, url, enabled)
  app.patch("/api/blog/rss-sources/:id", requireAdmin, async (req, res) => {
    const id = Number(routeParam(req, "id"));
    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ message: "Invalid source id" });
    }
    const parsed = partialUpdateSchema(insertBlogRssSourceSchema).safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.issues[0].message });
    }
    const updated = await storage.updateRssSource(id, parsed.data);
    if (!updated) return res.status(404).json({ message: "Source not found" });
    res.json(updated);
  });

  // DELETE /api/blog/rss-sources/:id — cascade-deletes blog_rss_items via FK
  app.delete("/api/blog/rss-sources/:id", requireAdmin, async (req, res) => {
    const id = Number(routeParam(req, "id"));
    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ message: "Invalid source id" });
    }
    const existing = await storage.getRssSource(id);
    if (!existing) return res.status(404).json({ message: "Source not found" });
    await storage.deleteRssSource(id);
    res.status(204).end();
  });

  // ========================================================================
  // Phase 37 — RSS Items Queue (BLOG2-08)
  // ========================================================================

  // GET /api/blog/rss-items?status=pending|used|skipped&limit=50&offset=0
  app.get("/api/blog/rss-items", requireAdmin, async (req, res) => {
    const querySchema = z.object({
      status: blogRssItemStatusSchema,
      limit: z.coerce.number().int().min(1).max(100).default(50),
      offset: z.coerce.number().int().min(0).default(0),
    });
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.issues[0].message });
    }
    const { status, limit, offset } = parsed.data;
    const rows = await storage.listRssItemsByStatus(status, limit, offset);
    res.json(rows);
  });

  // ========================================================================
  // Phase 37 — Job History + Retry + Cancel (BLOG2-10, BLOG2-11)
  // ========================================================================

  // GET /api/blog/jobs?limit=50 — last N jobs joined with sourceTitle
  app.get("/api/blog/jobs", requireAdmin, async (req, res) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
    const rows = await storage.listBlogGenerationJobs(limit);
    res.json(rows);
  });

  // POST /api/blog/jobs/:id/retry — re-run generation against the same RSS item
  // D-09: creates a NEW job row; the original failed row is preserved unchanged.
  app.post("/api/blog/jobs/:id/retry", requireAdmin, async (req, res) => {
    const id = Number(routeParam(req, "id"));
    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ message: "Invalid job id" });
    }
    const job = await storage.getBlogGenerationJob(id);
    if (!job) return res.status(404).json({ message: "Job not found" });
    if (!job.postId) {
      return res.status(409).json({
        message: "Source item no longer available — generate a new run instead",
      });
    }
    // Info-9: O(1) joined single-row read instead of scanning listBlogGenerationJobs(200).find(...)
    const jobRow = await storage.getBlogGenerationJobWithRssItem(id);
    if (!jobRow || !jobRow.rssItemId) {
      return res.status(409).json({
        message: "Source item no longer available — generate a new run instead",
      });
    }
    try {
      const result = await BlogGenerator.generate({ manual: true, rssItemId: jobRow.rssItemId });
      if (result.skipped) {
        return res.json({ skipped: true, reason: result.reason });
      }
      res.json({ jobId: result.jobId, postId: result.postId, post: result.post });
    } catch (err) {
      console.error("[blog-automation] POST /api/blog/jobs/:id/retry failed:", err);
      res.status(500).json({ error: "Blog generation failed" });
    }
  });

  // POST /api/blog/jobs/:id/cancel — release stale lock + mark job cancelled
  // D-10: only allowed if lockAcquiredAt is older than 10 minutes.
  app.post("/api/blog/jobs/:id/cancel", requireAdmin, async (req, res) => {
    const id = Number(routeParam(req, "id"));
    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ message: "Invalid job id" });
    }
    const job = await storage.getBlogGenerationJob(id);
    if (!job) return res.status(404).json({ message: "Job not found" });
    if (job.status !== "running") {
      return res.status(409).json({ message: "Only running jobs can be cancelled" });
    }
    const settings = await storage.getBlogSettings();
    const STALE_MS = 10 * 60 * 1000;
    const lockedAt = settings?.lockAcquiredAt ? new Date(settings.lockAcquiredAt).getTime() : 0;
    const ageMs = Date.now() - lockedAt;
    if (!lockedAt || ageMs < STALE_MS) {
      return res.status(409).json({
        message: `Lock not stale yet (age: ${Math.round(ageMs / 1000)}s; needs >600s)`,
      });
    }
    if (settings) {
      // Release the lock only — a full-snapshot write here could clobber
      // admin edits saved while the stale job was stuck.
      await storage.upsertBlogSettings({ lockAcquiredAt: null });
    }
    const updated = await storage.updateBlogGenerationJob(id, {
      status: "failed",
      reason: "cancelled_by_admin",
      completedAt: new Date(),
    });
    res.json(updated);
  });

  // ========================================================================
  // Phase 37 — Preview-then-Commit (BLOG2-09)
  // ========================================================================

  // POST /api/blog/preview — generate WITHOUT writing post or job row
  // D-07: optional rssItemId override; otherwise uses selectNextRssItem.
  app.post("/api/blog/preview", requireAdmin, async (req, res) => {
    const bodySchema = z.object({
      rssItemId: z.number().int().positive().optional(),
    });
    const parsed = bodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.issues[0].message });
    }
    try {
      const result = await runPreview({ rssItemId: parsed.data.rssItemId });
      if (result.skipped) {
        return res.json({ skipped: true, reason: result.reason });
      }
      res.json({
        skipped: false,
        preview: {
          title: result.result.title,
          slug: result.result.slug,
          content: result.result.content,
          excerpt: result.result.excerpt,
          metaDescription: result.result.metaDescription,
          focusKeyword: result.result.focusKeyword,
          tags: result.result.tags,
          featureImageUrl: result.result.featureImageUrl,
          // null on a preview that ran on the pillar rotation alone (SC-04).
          rssItemId: result.result.rssItem?.id ?? null,
          sourceTitle: result.result.rssItem?.title ?? null,
        },
      });
    } catch (err) {
      console.error("[blog-automation] POST /api/blog/preview failed:", err);
      res.status(500).json({ error: "Blog preview failed" });
    }
  });

  // POST /api/blog/posts/from-preview — atomic commit of a previewed payload
  // D-07: createBlogPost + markRssItemUsed in one handler. If markRssItemUsed
  // fails after createBlogPost succeeds, the post is preserved (matches the
  // generator's contract: post creation is the source of truth).
  app.post("/api/blog/posts/from-preview", requireAdmin, async (req, res) => {
    const bodySchema = z.object({
      title: z.string().min(1).max(500),
      content: z.string().min(1),
      excerpt: z.string().default(""),
      metaDescription: z.string().default(""),
      focusKeyword: z.string().default(""),
      tags: z.array(z.string()).default([]),
      featureImageUrl: z.string().url().nullable().default(null),
      rssItemId: z.number().int().positive(),
    });
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.issues[0].message });
    }
    const data = parsed.data;
    // Recompute slug server-side defensively (Info-8: do not trust client slug).
    const slug = slugifyTitle(data.title) || `blog-post-${Date.now()}`;
    try {
      const post = await storage.createBlogPost({
        title: data.title,
        slug,
        // The preview was sanitised, but the client round-trips the string;
        // every other write path into blog_posts.content sanitises here too.
        content: sanitizeBlogHtml(data.content),
        excerpt: data.excerpt,
        metaDescription: data.metaDescription,
        focusKeyword: data.focusKeyword,
        tags: data.tags.join(", "),
        featureImageUrl: data.featureImageUrl,
        status: "draft",
        authorName: "AI Assistant",
      });
      try {
        await storage.markRssItemUsed(data.rssItemId, post.id);
      } catch (markErr) {
        const m = markErr instanceof Error ? markErr.message : String(markErr);
        console.warn(`[from-preview] markRssItemUsed failed for item ${data.rssItemId}: ${m}`);
      }
      res.status(201).json(post);
    } catch (err) {
      console.error("[blog-automation] POST /api/blog/posts/from-preview failed:", err);
      res.status(500).json({ error: "Failed to create post" });
    }
  });

  // ========================================================================
  // Autopost port — approval queue + feedback learning loop
  // ========================================================================

  // POST /api/blog/posts/:id/approve — publish the draft NOW and record a
  // positive signal the generator will feed into future prompts.
  app.post("/api/blog/posts/:id/approve", requireAdmin, async (req, res) => {
    const id = Number(routeParam(req, "id"));
    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ message: "Invalid post id" });
    }
    try {
      // Autoblog-parity SC-07: the SAME decision the Telegram webhook applies.
      // Two copies is how the panel and the bot drift apart.
      const result = await approveBlogPost(id);
      if (!result.ok) return res.status(404).json({ message: "Post not found" });
      // 409 is kept for the panel: a human who clicked Approve on a stale page
      // should be told the state moved, not shown a silent success.
      if (result.alreadyDecided) return res.status(409).json({ message: "Post is already published" });
      res.json(result.post);
    } catch (err) {
      console.error("[blog-automation] POST /api/blog/posts/:id/approve failed:", err);
      res.status(500).json({ error: "Failed to approve post" });
    }
  });

  // POST /api/blog/posts/:id/reject — record a negative signal (the optional
  // reason is the strongest learning input) and DELETE the post. Title/topic
  // are snapshotted on the feedback row so learning survives the deletion.
  app.post("/api/blog/posts/:id/reject", requireAdmin, async (req, res) => {
    const id = Number(routeParam(req, "id"));
    if (!Number.isFinite(id) || id <= 0) {
      return res.status(400).json({ message: "Invalid post id" });
    }
    const bodySchema = z.object({ reason: z.string().max(1000).optional() });
    const parsed = bodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.issues[0].message });
    }
    try {
      // A typed reason DOES ride along from here — unlike the Telegram path,
      // someone actually wrote it, and the generator reads it as a lesson.
      const result = await rejectBlogPost(id, parsed.data.reason ?? null);
      if (!result.ok) return res.status(404).json({ message: "Post not found" });
      res.json({ success: true });
    } catch (err) {
      console.error("[blog-automation] POST /api/blog/posts/:id/reject failed:", err);
      res.status(500).json({ error: "Failed to reject post" });
    }
  });

  // ========================================================================
  // Telegram blog approvals (autoblog-parity SC-07, MASTER §6)
  // ========================================================================

  // GET /api/blog/telegram — panel state. Neither token is ever returned: the
  // panel only needs to know whether one is stored.
  app.get("/api/blog/telegram", requireAdmin, async (_req, res) => {
    const settings = await storage.getTelegramSettings();
    const chatIds = (settings?.chatIds ?? []) as string[];
    res.json({
      // Approvals ride on top of the Telegram integration: without a bot and a
      // chat there is nothing to enable, and the panel has to say so rather
      // than failing on save.
      integrationConfigured: Boolean(settings?.botToken && chatIds.length > 0),
      approvalsEnabled: settings?.approvalsEnabled ?? false,
      hasApprovalsBotToken: Boolean(settings?.approvalsBotToken),
      approvalsChatIds: (settings?.approvalsChatIds ?? []) as string[],
      /** What a card would actually be sent to, after the fallback. */
      effectiveChatIds: settings ? resolveApprovalsChatIds(settings) : [],
      webhookConfigured: Boolean(settings?.webhookSecret),
      webhookUrl: webhookUrl(),
    });
  });

  // PUT /api/blog/telegram — turn approvals on or off.
  app.put("/api/blog/telegram", requireAdmin, async (req, res) => {
    const bodySchema = z.object({
      enabled: z.boolean(),
      // "********" (or omitted) preserves the stored token; "" clears it so the
      // install falls back to its alert bot.
      botToken: z.string().max(300).optional(),
      chatIds: z.array(z.string().max(120)).max(20).optional(),
    });
    const parsed = bodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.issues[0].message });
    }

    const existing = await storage.getTelegramSettings();
    if (!existing) {
      return res.status(400).json({ message: "Configure a integração do Telegram antes de ativar as aprovações." });
    }

    try {
      if (!parsed.data.enabled) {
        const token = resolveApprovalsBotToken(existing);
        if (existing.approvalsEnabled && token) {
          const removed = await deleteTelegramWebhook(token);
          if (!removed.success) {
            // Not fatal: the secret is dropped below, so the endpoint refuses
            // every later delivery even if Telegram still holds the URL.
            console.warn("[blog-automation] could not deregister the Telegram webhook:", removed.message);
          }
        }
        await storage.saveTelegramSettings({
          ...existing,
          approvalsEnabled: false,
          webhookSecret: null,
        } as never);
        return res.json({ approvalsEnabled: false, webhookConfigured: false });
      }

      const chatIds = (parsed.data.chatIds ?? (existing.approvalsChatIds as string[] | undefined) ?? [])
        .map((id) => id.trim())
        .filter(Boolean);

      // Rejected here rather than on the first send, where the only symptom is
      // silence: nobody notices a draft nobody was told about.
      const invalid = chatIds.filter((id) => !parseTelegramTarget(id));
      if (invalid.length > 0) {
        return res.status(400).json({
          message: `Chat id inválido: ${invalid.join(", ")}. Use o id numérico, opcionalmente com o tópico como "<chat_id>:<thread_id>".`,
        });
      }

      const approvalsBotToken = parsed.data.botToken === undefined || parsed.data.botToken === "********"
        ? (existing.approvalsBotToken ?? null)
        : (parsed.data.botToken.trim() || null);

      const token = resolveApprovalsBotToken({ botToken: existing.botToken, approvalsBotToken });
      if (!token) {
        return res.status(400).json({ message: "Um token de bot é necessário para ativar as aprovações." });
      }
      if (resolveApprovalsChatIds({ chatIds: existing.chatIds, approvalsChatIds: chatIds }).length === 0) {
        return res.status(400).json({ message: "Adicione ao menos um chat antes de ativar as aprovações." });
      }

      const url = webhookUrl();
      if (!url) {
        return res.status(400).json({ message: "SITE_URL não está configurado, então não há URL pública para o webhook." });
      }

      // Swapping the approvals bot must not leave the PREVIOUS bot holding a
      // live webhook: it would keep delivering callbacks, and — since the
      // secret survives a plain re-save — they would still authenticate.
      const previousToken = resolveApprovalsBotToken(existing);
      const tokenChanged = Boolean(previousToken) && previousToken !== token;
      if (existing.approvalsEnabled && tokenChanged && previousToken) {
        const removed = await deleteTelegramWebhook(previousToken);
        if (!removed.success) {
          console.warn("[blog-automation] could not deregister the previous Telegram webhook:", removed.message);
        }
      }

      // Rotated on a FRESH enable — a secret that leaked while approvals were
      // off must not still be valid when they come back on — but kept across a
      // re-save, so saving the panel is not a silent invalidation.
      const secret = existing.approvalsEnabled && existing.webhookSecret && !tokenChanged
        ? existing.webhookSecret
        : newWebhookSecret();

      // Registration first, persistence second: storing approvalsEnabled for a
      // webhook Telegram rejected leaves a panel claiming a feature that cannot
      // fire.
      const registered = await setTelegramWebhook(token, url, secret);
      if (!registered.success) {
        return res.status(400).json({ message: `O Telegram recusou o webhook: ${registered.message}` });
      }

      await storage.saveTelegramSettings({
        ...existing,
        approvalsEnabled: true,
        approvalsBotToken,
        approvalsChatIds: chatIds,
        webhookSecret: secret,
      } as never);

      res.json({ approvalsEnabled: true, webhookConfigured: true, webhookUrl: url });
    } catch (err) {
      console.error("[blog-automation] PUT /api/blog/telegram failed:", err);
      res.status(500).json({ error: "Failed to save Telegram approvals" });
    }
  });

  // POST /api/blog/telegram/reconcile — re-register a webhook that went stale.
  //
  // Telegram drops a webhook whose URL stops resolving, and the only symptom is
  // that approval buttons quietly stop working. Comparing what Telegram thinks
  // the URL is against what it should be is the difference between noticing in
  // one click and noticing when someone asks why a draft was never published.
  app.post("/api/blog/telegram/reconcile", requireAdmin, async (_req, res) => {
    const settings = await storage.getTelegramSettings();
    if (!settings?.approvalsEnabled || !settings.webhookSecret) {
      return res.status(400).json({ message: "As aprovações não estão ativas." });
    }
    const token = resolveApprovalsBotToken(settings);
    const url = webhookUrl();
    if (!token || !url) {
      return res.status(400).json({ message: "Configuração incompleta para reconciliar o webhook." });
    }

    const info = await getTelegramWebhookInfo(token);
    if (!info.success) {
      return res.status(502).json({ message: info.message ?? "Não foi possível consultar o Telegram." });
    }
    if (info.url === url && !info.lastErrorMessage) {
      return res.json({ status: "ok", url, reRegistered: false });
    }

    const registered = await setTelegramWebhook(token, url, settings.webhookSecret);
    if (!registered.success) {
      return res.status(502).json({ message: `O Telegram recusou o webhook: ${registered.message}` });
    }
    res.json({ status: "ok", url, reRegistered: true, previousUrl: info.url, previousError: info.lastErrorMessage ?? null });
  });

  // POST /api/blog/telegram/webhook — PUBLIC.
  //
  // Telegram POSTs here when someone taps Aprovar/Rejeitar on a draft card.
  // Unauthenticated by necessity, so it is defended in depth:
  //   1. approvals must be enabled AND a secret stored, otherwise it 404s;
  //   2. X-Telegram-Bot-Api-Secret-Token must match that secret in constant
  //      time — the only real proof the caller is Telegram;
  //   3. the originating chat must be one the card could have been sent to, so
  //      a stranger who somehow reaches the bot cannot publish anything.
  //
  // After the secret checks out EVERY outcome answers 200: a non-2xx makes
  // Telegram redeliver the same update for hours, which for an already-applied
  // decision is pure noise.
  app.post(
    "/api/blog/telegram/webhook",
    // The settings read happens before the secret can be compared, so an
    // unauthenticated flood would otherwise be free database reads. 60/min is
    // far above a real install's card volume and far below anything worth
    // spending queries on.
    rateLimitMiddleware({ limit: 60, windowMs: 60_000, message: "Too many requests." }),
    async (req: Request, res: Response) => {
      let settings;
      try {
        settings = await storage.getTelegramSettings();
      } catch (err) {
        console.error("[blog-automation] telegram webhook settings read failed:", err);
        return res.status(500).json({ ok: false });
      }

      if (!settings?.approvalsEnabled || !settings.webhookSecret) {
        return res.status(404).json({ ok: false });
      }
      if (!webhookSecretMatches(req.get("X-Telegram-Bot-Api-Secret-Token"), settings.webhookSecret)) {
        console.warn("[blog-automation] telegram webhook delivery with a bad secret");
        return res.status(401).json({ ok: false });
      }

      const callbackQuery = (req.body ?? {}).callback_query;
      if (!callbackQuery) {
        // allowed_updates is narrowed to callback_query, but a webhook set by
        // hand could still deliver others. Acknowledge and ignore.
        return res.json({ ok: true });
      }

      // The same resolver the sender used, so the bot answering a callback is
      // always the bot whose card produced it.
      const botToken = resolveApprovalsBotToken(settings);
      if (!botToken) return res.status(404).json({ ok: false });

      const callbackId: string | undefined = callbackQuery.id;
      const chatId = callbackQuery.message?.chat?.id;
      const messageId: number | undefined = callbackQuery.message?.message_id;

      // The same list the card was sent to: a chat that cannot receive a card
      // must not be able to act on one either.
      if (chatId === undefined || !allowedCallbackChatIds(settings).includes(String(chatId))) {
        console.warn("[blog-automation] telegram callback from an unauthorised chat");
        if (callbackId) await answerCallbackQuery(botToken, callbackId, "Este chat não está autorizado.");
        return res.json({ ok: true });
      }

      const parsed = parseBlogCallbackData(callbackQuery.data);
      if (!parsed) {
        if (callbackId) await answerCallbackQuery(botToken, callbackId, "Ação não suportada.");
        return res.json({ ok: true });
      }

      try {
        const result = parsed.action === "approve"
          ? await approveBlogPost(parsed.postId)
          // No reason from here, deliberately — see rejectBlogPost's comment.
          : await rejectBlogPost(parsed.postId, null);

        let toast: string;
        if (!result.ok) toast = "Esse post não existe mais.";
        else if (result.alreadyDecided) toast = "Já publicado.";
        else toast = parsed.action === "approve" ? "Publicado." : "Rejeitado.";

        if (callbackId) await answerCallbackQuery(botToken, callbackId, toast);
        // Strip the buttons so the card reads as spent, whatever the outcome.
        if (messageId !== undefined) await editMessageReplyMarkup(botToken, chatId, messageId);
      } catch (err) {
        console.error("[blog-automation] telegram blog decision failed:", err);
        if (callbackId) await answerCallbackQuery(botToken, callbackId, "Algo deu errado. Use o painel.");
      }

      return res.json({ ok: true });
    },
  );

  // GET /api/blog/ai-usage?days=30 — what the blog has cost (autoblog-parity SC-11).
  //
  // Grouped by step AND status: failed and skipped calls still cost money on
  // some providers, and a total that silently drops them is exactly the number
  // people are surprised by on the invoice.
  app.get("/api/blog/ai-usage", requireAdmin, async (req, res) => {
    const days = Math.min(Math.max(Number(req.query.days) || 30, 1), 365);
    const rows = await storage.getBlogAiUsageSummary(days);

    const totals = rows.reduce(
      (acc, row) => ({
        calls: acc.calls + row.calls,
        costUsd: acc.costUsd + row.costUsd,
        inputTokens: acc.inputTokens + row.inputTokens,
        outputTokens: acc.outputTokens + row.outputTokens,
      }),
      { calls: 0, costUsd: 0, inputTokens: 0, outputTokens: 0 },
    );

    // The spend per PUBLISHED post is what decides whether this feature pays
    // for itself; total spend alone does not, because it grows with whatever
    // cadence was configured. null, not 0, when nothing was published — an
    // honest "no answer yet" beats a division by zero dressed up as a number.
    const posts = rows
      .filter((row) => row.step === "blog_post" && row.status === "success")
      .reduce((sum, row) => sum + row.calls, 0);

    res.json({
      days,
      rows,
      totals,
      costPerPost: posts > 0 ? totals.costUsd / posts : null,
    });
  });

  // GET /api/blog/feedback?limit=20 — recent approve/reject signals for the admin UI.
  app.get("/api/blog/feedback", requireAdmin, async (req, res) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const rows = await storage.listBlogPostFeedback(limit);
    res.json(rows);
  });
}
