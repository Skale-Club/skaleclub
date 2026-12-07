import { partialUpdateSchema } from "#shared/partial-update-schema.js";
import { routeParam } from "../lib/routeParam.js";
import type { Express } from "express";
import { z } from "zod";
import OpenAI from "openai";
import { storage } from "../storage.js";
import { insertChatIntegrationsSchema } from "#shared/schema.js";
import { parseTelegramTarget } from "#shared/blog-contract.js";
import { getGeminiClient } from "../lib/gemini.js";
import { getOpenRouterClient } from "../lib/openrouter.js";
import {
  setRuntimeOpenAiKey,
  setRuntimeGeminiKey,
  setRuntimeOpenRouterKey,
  getRuntimeOpenAiKey,
  getRuntimeGeminiKey,
  getRuntimeOpenRouterKey,
  setRuntimeGroqKey,
  getRuntimeGroqKey,
} from "../lib/ai-provider.js";
import { testGHLConnection, getGHLCustomFields } from "../integrations/ghl.js";
import {
  validateKey as validateXphereKey,
  listXphereDeliveries,
  retryXphereDelivery,
  reconcileMissingXphereDeliveries,
  cancelPendingXphereDeliveries,
  queueXphereDeliverySweep,
} from "../integrations/xphere.js";
import type { XphereSettings } from "#shared/schema.js";
import { requireAdmin, sendError, isAuthorizedCronRequest } from "./_shared.js";
import { recordJobHeartbeat } from "../lib/jobHeartbeat.js";
import {
  getFormTranscriptionSettings,
  serializeTranscriptionModel,
  type FormTranscriptionProvider,
} from "../lib/form-audio.js";

// ─── AI Model Defaults ───────────────────────────────────────────────────────

export const DEFAULT_CHAT_MODEL = 'gpt-4o-mini';
export const DEFAULT_GEMINI_MODEL = "gemini-2.0-flash";
export const DEFAULT_OPENROUTER_MODEL = "openai/gpt-4o-mini";
export const DEFAULT_GROQ_CHAT_MODEL = "llama-3.1-8b-instant";

// ─── OpenRouter Model Cache ──────────────────────────────────────────────────

type OpenRouterModelItem = {
  id: string;
  name?: string;
  description?: string;
  contextLength?: number;
  pricing?: { prompt?: string; completion?: string };
  // e.g. ["text"] or ["text", "image"] — used by the blog automation panel
  // to offer only image-capable models in the image-model picker.
  outputModalities?: string[];
};

const OPENROUTER_MODEL_FALLBACKS: OpenRouterModelItem[] = [
  { id: "openai/gpt-4o-mini", name: "OpenAI: GPT-4o mini" },
  { id: "openai/gpt-4o", name: "OpenAI: GPT-4o" },
  { id: "anthropic/claude-3.5-sonnet", name: "Anthropic: Claude 3.5 Sonnet" },
  { id: "meta-llama/llama-3.1-70b-instruct", name: "Meta: Llama 3.1 70B Instruct" },
  { id: "google/gemini-2.0-flash-001", name: "Google: Gemini 2.0 Flash" },
  { id: "z-ai/glm-5", name: "Z.AI: GLM-5" },
];

let openRouterModelsCache: { expiresAt: number; models: OpenRouterModelItem[] } | null = null;

async function getOpenRouterModels(): Promise<OpenRouterModelItem[]> {
  if (openRouterModelsCache && Date.now() < openRouterModelsCache.expiresAt) {
    return openRouterModelsCache.models;
  }

  const keyToUse =
    getRuntimeOpenRouterKey() ||
    process.env.OPENROUTER_API_KEY ||
    (await storage.getChatIntegration("openrouter"))?.apiKey;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "HTTP-Referer": process.env.OPENROUTER_HTTP_REFERER || process.env.APP_URL || "http://localhost:1000",
    "X-Title": process.env.OPENROUTER_APP_NAME || "SkaleClub",
  };
  if (keyToUse) headers.Authorization = `Bearer ${keyToUse}`;

  const response = await fetch("https://openrouter.ai/api/v1/models", { method: "GET", headers });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Failed to fetch OpenRouter models (${response.status}): ${body.slice(0, 200)}`);
  }

  const json = (await response.json()) as { data?: any[] };
  const models = (Array.isArray(json.data) ? json.data : [])
    .map((item): OpenRouterModelItem | null => {
      const id = typeof item?.id === "string" ? item.id : "";
      if (!id) return null;
      return {
        id,
        name: typeof item?.name === "string" ? item.name : undefined,
        description: typeof item?.description === "string" ? item.description : undefined,
        contextLength: typeof item?.context_length === "number" ? item.context_length : undefined,
        pricing: item?.pricing && typeof item.pricing === "object"
          ? {
            prompt: typeof item.pricing.prompt === "string" ? item.pricing.prompt : undefined,
            completion: typeof item.pricing.completion === "string" ? item.pricing.completion : undefined,
          }
          : undefined,
        outputModalities: Array.isArray(item?.architecture?.output_modalities)
          ? item.architecture.output_modalities.filter((m: unknown): m is string => typeof m === "string")
          : undefined,
      };
    })
    .filter((item): item is OpenRouterModelItem => Boolean(item))
    .sort((a, b) => a.id.localeCompare(b.id));

  openRouterModelsCache = { models, expiresAt: Date.now() + 5 * 60 * 1000 };
  return models;
}

// ─── AI Client Factories ─────────────────────────────────────────────────────

function getOpenAIClient(apiKey?: string) {
  const key = apiKey || getRuntimeOpenAiKey() || process.env.OPENAI_API_KEY;
  if (!key) return null;
  return new OpenAI({ apiKey: key });
}

function getGeminiOpenAIClient(apiKey?: string) {
  const key = apiKey || getRuntimeGeminiKey() || process.env.GEMINI_API_KEY;
  if (!key) return null;
  return getGeminiClient(key);
}

function getOpenRouterOpenAIClient(apiKey?: string) {
  const key = apiKey || getRuntimeOpenRouterKey() || process.env.OPENROUTER_API_KEY;
  if (!key) return null;
  return getOpenRouterClient(key);
}

// ─── Twilio Helpers ──────────────────────────────────────────────────────────

const cleanPhone = (value?: string | null): string =>
  (value || "").toString().replace(/[\s()-]/g, "").trim();

const parseRecipients = (numbers?: string[] | null, fallback?: string | null): string[] => {
  const recipients: string[] = [];
  const push = (val?: string | null) => {
    const cleaned = cleanPhone(val);
    if (cleaned) recipients.push(cleaned);
  };
  if (Array.isArray(numbers)) {
    for (const num of numbers) push(num);
  }
  push(fallback);
  return Array.from(new Set(recipients));
};

const twilioSettingsSchema = z.object({
  accountSid: z.string().trim().optional(),
  authToken: z.string().trim().optional(),
  fromPhoneNumber: z.string().trim().optional(),
  toPhoneNumber: z.string().trim().optional(),
  toPhoneNumbers: z.array(z.string().trim()).optional(),
  notifyOnNewChat: z.boolean().optional(),
  enabled: z.boolean().optional(),
});

const telegramSettingsSchema = z.object({
  botToken: z.string().trim().optional(),
  // Legacy single destination. Still accepted so an older client keeps working;
  // it is folded into chatIds below.
  chatId: z.string().trim().optional(),
  chatIds: z.array(z.string().trim()).optional(),
  enabled: z.boolean().optional(),
});

const resendSettingsSchema = z.object({
  apiKey: z.string().trim().optional(),
  fromName: z.string().trim().optional(),
  fromEmail: z.string().trim().optional(),
  toEmails: z.array(z.string().trim()).optional(),
  enabled: z.boolean().optional(),
});

const xphereSettingsSchema = z.object({
  apiKey: z.string().trim().optional(),
  enabled: z.boolean().optional(),
  bookingEnabled: z.boolean().optional(),
  bookingProfileSlug: z.string().trim().max(120).optional(),
  inPersonEventSlug: z.string().trim().max(120).optional(),
  onlineEventSlug: z.string().trim().max(120).optional(),
  visitTypeQuestionId: z.string().trim().max(120).optional(),
  inPersonAnswerValue: z.string().trim().max(120).optional(),
  onlineAnswerValue: z.string().trim().max(120).optional(),
  tenantRef: z.string().trim().min(1, "Tenant reference cannot be empty").max(80).optional(),
});

const XPHERE_MASK = '********';

function sanitizeXphereMessage(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  return message.replace(/xph_[a-zA-Z0-9]+/g, '[REDACTED]').slice(0, 300);
}

/**
 * Connection-test endpoints intentionally surface the upstream provider's
 * message so an admin can act on it ("invalid api key", "quota exceeded").
 * Keep only the first line and strip URLs, absolute paths and key-shaped
 * tokens so a stack trace, internal hostname or credential can never ride along.
 */
function sanitizeUpstreamMessage(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const firstLine = (raw.split('\n')[0] || '').trim();
  if (!firstLine) return fallback;
  const cleaned = firstLine
    .replace(/https?:\/\/\S+/gi, '[url]')
    .replace(/(?:\/[\w.@-]+){2,}\/?/g, '[path]')
    .replace(/\b[A-Za-z]{2,6}[-_][A-Za-z0-9_-]{16,}\b/g, '[REDACTED]')
    .slice(0, 200)
    .trim();
  return cleaned || fallback;
}

function toXphereResponse(s: XphereSettings | undefined) {
  const iso = (d: Date | null | undefined) => (d ? new Date(d).toISOString() : null);
  return {
    enabled: s?.enabled ?? false,
    apiKey: s?.apiKey ? XPHERE_MASK : '',
    keyPrefix: s?.keyPrefix ?? null,
    xphereOrgId: s?.xphereOrgId ?? null,
    xphereOrgName: s?.xphereOrgName ?? null,
    status: s?.status ?? 'disconnected',
    lastValidatedAt: iso(s?.lastValidatedAt),
    lastSuccessAt: iso(s?.lastSuccessAt),
    lastErrorAt: iso(s?.lastErrorAt),
    lastErrorCode: s?.lastErrorCode ?? null,
    bookingEnabled: s?.bookingEnabled ?? false,
    bookingProfileSlug: s?.bookingProfileSlug ?? '',
    inPersonEventSlug: s?.inPersonEventSlug ?? '',
    onlineEventSlug: s?.onlineEventSlug ?? '',
    visitTypeQuestionId: s?.visitTypeQuestionId || 'tipoVisita',
    inPersonAnswerValue: s?.inPersonAnswerValue || 'presencial',
    onlineAnswerValue: s?.onlineAnswerValue || 'online',
    tenantRef: s?.tenantRef || 'skaleclub',
  };
}

// ─── Routes ──────────────────────────────────────────────────────────────────

export function registerIntegrationRoutes(app: Express) {
  // Seed runtime cache from env at startup
  const envOpenAiKey = process.env.OPENAI_API_KEY || "";
  const envGeminiKey = process.env.GEMINI_API_KEY || "";
  const envOpenRouterKey = process.env.OPENROUTER_API_KEY || "";
  if (envOpenAiKey) setRuntimeOpenAiKey(envOpenAiKey);
  if (envGeminiKey) setRuntimeGeminiKey(envGeminiKey);
  if (envOpenRouterKey) setRuntimeOpenRouterKey(envOpenRouterKey);

  // ===============================
  // OpenAI Integration Routes
  // ===============================

  app.get('/api/integrations/openai', requireAdmin, async (_req, res) => {
    try {
      const integration = await storage.getChatIntegration('openai');
      res.json({
        provider: 'openai',
        enabled: integration?.enabled || false,
        model: integration?.model || DEFAULT_CHAT_MODEL,
        hasKey: !!(getRuntimeOpenAiKey() || process.env.OPENAI_API_KEY || integration?.apiKey),
      });
    } catch (err) {
      console.error('[integrations] GET /api/integrations/openai failed', err);
      res.status(500).json({ message: 'Failed to load OpenAI settings' });
    }
  });

  app.put('/api/integrations/openai', requireAdmin, async (req, res) => {
    try {
      const existing = await storage.getChatIntegration('openai');
      const payload = partialUpdateSchema(insertChatIntegrationsSchema)
        .extend({ apiKey: z.string().min(10).optional() })
        .parse({ ...req.body, provider: 'openai' });

      const providedKey = payload.apiKey && payload.apiKey !== '********' ? payload.apiKey : undefined;
      const keyToPersist = providedKey ?? existing?.apiKey ?? getRuntimeOpenAiKey() ?? process.env.OPENAI_API_KEY;
      if (providedKey) setRuntimeOpenAiKey(providedKey);

      const willEnable = payload.enabled ?? false;
      if (willEnable && !keyToPersist) {
        return res.status(400).json({ message: 'Provide a valid API key and test it before enabling.' });
      }

      const updated = await storage.upsertChatIntegration({
        provider: 'openai',
        enabled: payload.enabled ?? false,
        model: payload.model || DEFAULT_CHAT_MODEL,
        apiKey: keyToPersist,
      });

      res.json({ ...updated, hasKey: !!keyToPersist, apiKey: undefined });
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: 'Validation error', errors: err.issues });
      }
      console.error('[integrations] PUT /api/integrations/openai failed', err);
      res.status(500).json({ message: 'Failed to save OpenAI settings' });
    }
  });

  app.post('/api/integrations/openai/test', requireAdmin, async (req, res) => {
    try {
      const { apiKey, model } = z.object({ apiKey: z.string().min(10).optional(), model: z.string().optional() }).parse(req.body);
      const existing = await storage.getChatIntegration('openai');
      const keyToUse =
        (apiKey && apiKey !== '********' ? apiKey : undefined) ||
        getRuntimeOpenAiKey() ||
        process.env.OPENAI_API_KEY ||
        existing?.apiKey;

      if (!keyToUse) return res.status(400).json({ success: false, message: 'API key is required' });

      const client = getOpenAIClient(keyToUse);
      if (!client) return res.status(400).json({ success: false, message: 'Invalid API key' });

      try {
        await client.chat.completions.create({
          model: model || DEFAULT_CHAT_MODEL,
          messages: [{ role: 'user', content: 'Say pong' }],
          max_tokens: 5,
        });
      } catch (err: any) {
        console.error('[integrations] OpenAI connection test failed', err);
        const message = sanitizeUpstreamMessage(err, 'Failed to test OpenAI connection');
        const status = err?.status || err?.response?.status;
        return res.status(500).json({ success: false, message: status ? `OpenAI error (${status}): ${message}` : message });
      }

      setRuntimeOpenAiKey(keyToUse);
      await storage.upsertChatIntegration({
        provider: 'openai',
        enabled: existing?.enabled ?? false,
        model: model || existing?.model || DEFAULT_CHAT_MODEL,
        apiKey: keyToUse,
      });

      res.json({ success: true, message: 'Connection successful' });
    } catch (err: any) {
      console.error('[integrations] POST /api/integrations/openai/test failed', err);
      res.status(500).json({ success: false, message: 'Failed to test OpenAI connection' });
    }
  });

  // ===============================
  // Gemini Integration Routes
  // ===============================

  app.get('/api/integrations/gemini', requireAdmin, async (_req, res) => {
    try {
      const integration = await storage.getChatIntegration('gemini');
      res.json({
        provider: 'gemini',
        enabled: integration?.enabled || false,
        model: integration?.model || DEFAULT_GEMINI_MODEL,
        // Presentation generator model — falls back to the chat model on the client.
        presentationModel: integration?.presentationModel || null,
        hasKey: !!(getRuntimeGeminiKey() || process.env.GEMINI_API_KEY || integration?.apiKey),
      });
    } catch (err) {
      console.error('[integrations] GET /api/integrations/gemini failed', err);
      res.status(500).json({ message: 'Failed to load Gemini settings' });
    }
  });

  app.put('/api/integrations/gemini', requireAdmin, async (req, res) => {
    try {
      const existing = await storage.getChatIntegration('gemini');
      const payload = partialUpdateSchema(insertChatIntegrationsSchema)
        .extend({
          apiKey: z.string().min(10).optional(),
          presentationModel: z.string().min(1).nullable().optional(),
        })
        .parse({ ...req.body, provider: 'gemini' });

      const providedKey = payload.apiKey && payload.apiKey !== '********' ? payload.apiKey : undefined;
      const keyToPersist = providedKey ?? existing?.apiKey ?? getRuntimeGeminiKey() ?? process.env.GEMINI_API_KEY;
      if (providedKey) setRuntimeGeminiKey(providedKey);

      const willEnable = payload.enabled ?? false;
      if (willEnable && !keyToPersist) {
        return res.status(400).json({ message: 'Provide a valid API key and test it before enabling.' });
      }

      // Preserve presentationModel if the request didn't include it (PATCH semantics).
      const presentationModelToPersist =
        payload.presentationModel !== undefined
          ? payload.presentationModel
          : (existing?.presentationModel ?? null);

      const updated = await storage.upsertChatIntegration({
        provider: 'gemini',
        enabled: payload.enabled ?? false,
        model: payload.model || DEFAULT_GEMINI_MODEL,
        presentationModel: presentationModelToPersist,
        apiKey: keyToPersist,
      });

      res.json({ ...updated, hasKey: !!keyToPersist, apiKey: undefined });
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: 'Validation error', errors: err.issues });
      }
      console.error('[integrations] PUT /api/integrations/gemini failed', err);
      res.status(500).json({ message: 'Failed to save Gemini settings' });
    }
  });

  app.post('/api/integrations/gemini/test', requireAdmin, async (req, res) => {
    try {
      const { apiKey, model } = z.object({ apiKey: z.string().min(10).optional(), model: z.string().optional() }).parse(req.body);
      const existing = await storage.getChatIntegration('gemini');
      const keyToUse =
        (apiKey && apiKey !== '********' ? apiKey : undefined) ||
        getRuntimeGeminiKey() ||
        process.env.GEMINI_API_KEY ||
        existing?.apiKey;

      if (!keyToUse) return res.status(400).json({ success: false, message: 'API key is required' });

      const client = getGeminiOpenAIClient(keyToUse);
      if (!client) return res.status(400).json({ success: false, message: 'Invalid API key' });

      try {
        await client.chat.completions.create({
          model: model || DEFAULT_GEMINI_MODEL,
          messages: [{ role: 'user', content: 'Say pong' }],
          max_tokens: 5,
        });
      } catch (err: any) {
        console.error('[integrations] Gemini connection test failed', err);
        const message = sanitizeUpstreamMessage(err, 'Failed to test Gemini connection');
        const status = err?.status || err?.response?.status;
        return res.status(500).json({ success: false, message: status ? `Gemini error (${status}): ${message}` : message });
      }

      setRuntimeGeminiKey(keyToUse);
      await storage.upsertChatIntegration({
        provider: 'gemini',
        enabled: existing?.enabled ?? false,
        model: model || existing?.model || DEFAULT_GEMINI_MODEL,
        apiKey: keyToUse,
      });

      res.json({ success: true, message: 'Connection successful' });
    } catch (err: any) {
      console.error('[integrations] POST /api/integrations/gemini/test failed', err);
      res.status(500).json({ success: false, message: 'Failed to test Gemini connection' });
    }
  });

  // ===============================
  // OpenRouter Integration Routes
  // ===============================

  app.get('/api/integrations/openrouter', requireAdmin, async (_req, res) => {
    try {
      const integration = await storage.getChatIntegration('openrouter');
      res.json({
        provider: 'openrouter',
        enabled: integration?.enabled || false,
        model: integration?.model || DEFAULT_OPENROUTER_MODEL,
        hasKey: !!(getRuntimeOpenRouterKey() || process.env.OPENROUTER_API_KEY || integration?.apiKey),
      });
    } catch (err) {
      console.error('[integrations] GET /api/integrations/openrouter failed', err);
      res.status(500).json({ message: 'Failed to load OpenRouter settings' });
    }
  });

  app.put('/api/integrations/openrouter', requireAdmin, async (req, res) => {
    try {
      const existing = await storage.getChatIntegration('openrouter');
      const payload = partialUpdateSchema(insertChatIntegrationsSchema)
        .extend({ apiKey: z.string().min(10).optional() })
        .parse({ ...req.body, provider: 'openrouter' });

      const providedKey = payload.apiKey && payload.apiKey !== '********' ? payload.apiKey : undefined;
      const keyToPersist =
        providedKey ??
        existing?.apiKey ??
        getRuntimeOpenRouterKey() ??
        process.env.OPENROUTER_API_KEY;

      if (providedKey) {
        setRuntimeOpenRouterKey(providedKey);
        openRouterModelsCache = null;
      }

      const willEnable = payload.enabled ?? false;
      if (willEnable && !keyToPersist) {
        return res.status(400).json({ message: 'Provide a valid API key and test it before enabling.' });
      }

      const updated = await storage.upsertChatIntegration({
        provider: 'openrouter',
        enabled: payload.enabled ?? false,
        model: payload.model || DEFAULT_OPENROUTER_MODEL,
        apiKey: keyToPersist,
      });

      res.json({ ...updated, hasKey: !!keyToPersist, apiKey: undefined });
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: 'Validation error', errors: err.issues });
      }
      console.error('[integrations] PUT /api/integrations/openrouter failed', err);
      res.status(500).json({ message: 'Failed to save OpenRouter settings' });
    }
  });

  app.post('/api/integrations/openrouter/test', requireAdmin, async (req, res) => {
    try {
      const { apiKey, model } = z.object({ apiKey: z.string().min(10).optional(), model: z.string().optional() }).parse(req.body);
      const existing = await storage.getChatIntegration('openrouter');
      const keyToUse =
        (apiKey && apiKey !== '********' ? apiKey : undefined) ||
        getRuntimeOpenRouterKey() ||
        process.env.OPENROUTER_API_KEY ||
        existing?.apiKey;

      if (!keyToUse) return res.status(400).json({ success: false, message: 'API key is required' });

      const client = getOpenRouterOpenAIClient(keyToUse);
      if (!client) return res.status(400).json({ success: false, message: 'Invalid API key' });

      try {
        await client.chat.completions.create({
          model: model || existing?.model || DEFAULT_OPENROUTER_MODEL,
          messages: [{ role: 'user', content: 'Say pong' }],
          max_tokens: 5,
        });
      } catch (err: any) {
        console.error('[integrations] OpenRouter connection test failed', err);
        const message = sanitizeUpstreamMessage(err, 'Failed to test OpenRouter connection');
        const status = err?.status || err?.response?.status;
        return res.status(500).json({ success: false, message: status ? `OpenRouter error (${status}): ${message}` : message });
      }

      setRuntimeOpenRouterKey(keyToUse);
      await storage.upsertChatIntegration({
        provider: 'openrouter',
        enabled: existing?.enabled ?? false,
        model: model || existing?.model || DEFAULT_OPENROUTER_MODEL,
        apiKey: keyToUse,
      });

      res.json({ success: true, message: 'Connection successful' });
    } catch (err: any) {
      console.error('[integrations] POST /api/integrations/openrouter/test failed', err);
      res.status(500).json({ success: false, message: 'Failed to test OpenRouter connection' });
    }
  });

  app.get('/api/integrations/openrouter/models', requireAdmin, async (_req, res) => {
    try {
      const models = await getOpenRouterModels();
      res.json({ models, count: models.length });
    } catch (err) {
      console.error('[integrations] GET /api/integrations/openrouter/models failed', err);
      res.json({ models: OPENROUTER_MODEL_FALLBACKS, count: OPENROUTER_MODEL_FALLBACKS.length, warning: sanitizeUpstreamMessage(err, 'Failed to load OpenRouter models') });
    }
  });

  // ===============================
  // Groq Integration Routes
  // ===============================

  app.get('/api/integrations/groq', requireAdmin, async (_req, res) => {
    try {
      const integration = await storage.getChatIntegration('groq');
      res.json({
        provider: 'groq',
        enabled: integration?.enabled || false,
        model: integration?.model || DEFAULT_GROQ_CHAT_MODEL,
        hasKey: !!(getRuntimeGroqKey() || integration?.apiKey),
      });
    } catch (err) {
      console.error('[integrations] GET /api/integrations/groq failed', err);
      res.status(500).json({ message: 'Failed to load Groq settings' });
    }
  });

  app.put('/api/integrations/groq', requireAdmin, async (req, res) => {
    try {
      const existing = await storage.getChatIntegration('groq');
      const payload = z.object({
        apiKey: z.string().min(10).optional(),
        enabled: z.boolean().optional(),
        model: z.string().min(1).optional(),
      }).parse(req.body);
      const providedKey = payload.apiKey && payload.apiKey !== '********' ? payload.apiKey : undefined;
      const keyToPersist = providedKey ?? existing?.apiKey ?? getRuntimeGroqKey();

      if (providedKey) setRuntimeGroqKey(providedKey);

      const willEnable = payload.enabled ?? false;
      if (willEnable && !keyToPersist) {
        return res.status(400).json({ message: 'Provide a valid API key and test it before enabling.' });
      }

      const updated = await storage.upsertChatIntegration({
        provider: 'groq',
        enabled: willEnable,
        model: payload.model || existing?.model || DEFAULT_GROQ_CHAT_MODEL,
        apiKey: keyToPersist,
      });

      res.json({ ...updated, hasKey: !!keyToPersist, apiKey: undefined });
    } catch (err: any) {
      console.error('[integrations] PUT /api/integrations/groq failed', err);
      res.status(500).json({ message: 'Failed to save Groq settings' });
    }
  });

  app.post('/api/integrations/groq/test', requireAdmin, async (req, res) => {
    try {
      const { apiKey, model } = z.object({ apiKey: z.string().min(10).optional(), model: z.string().optional() }).parse(req.body);
      const existing = await storage.getChatIntegration('groq');
      const keyToUse =
        (apiKey && apiKey !== '********' ? apiKey : undefined) ||
        getRuntimeGroqKey() ||
        existing?.apiKey;

      if (!keyToUse) return res.status(400).json({ success: false, message: 'API key is required' });

      try {
        const Groq = (await import('groq-sdk')).default;
        const groq = new Groq({ apiKey: keyToUse });
        await groq.chat.completions.create({
          model: model || existing?.model || DEFAULT_GROQ_CHAT_MODEL,
          messages: [{ role: 'user', content: 'pong' }],
          max_tokens: 1,
        });
      } catch (err: any) {
        console.error('[integrations] Groq connection test failed', err);
        const msg = sanitizeUpstreamMessage(err, 'Failed to connect to Groq');
        const status = err?.status || err?.response?.status;
        return res.status(500).json({ success: false, message: status ? `Groq error (${status}): ${msg}` : msg });
      }

      setRuntimeGroqKey(keyToUse);
      await storage.upsertChatIntegration({
        provider: 'groq',
        enabled: existing?.enabled ?? false,
        model: model || existing?.model || DEFAULT_GROQ_CHAT_MODEL,
        apiKey: keyToUse,
      });

      res.json({ success: true, message: 'Connection successful' });
    } catch (err: any) {
      console.error('[integrations] POST /api/integrations/groq/test failed', err);
      res.status(500).json({ success: false, message: 'Failed to test Groq connection' });
    }
  });

  app.get('/api/integrations/form-transcription', requireAdmin, async (_req, res) => {
    try {
      const settings = await getFormTranscriptionSettings();
      res.json(settings);
    } catch (err) {
      console.error('[integrations] GET /api/integrations/form-transcription failed', err);
      res.status(500).json({ message: 'Failed to load transcription settings' });
    }
  });

  app.put('/api/integrations/form-transcription', requireAdmin, async (req, res) => {
    try {
      const payload = z.object({
        provider: z.enum(['groq', 'openrouter']),
        model: z.string().min(1),
        enabled: z.boolean().optional(),
      }).parse(req.body) as { provider: FormTranscriptionProvider; model: string; enabled?: boolean };

      if (payload.provider === 'groq') {
        const groq = await storage.getChatIntegration('groq');
        if (!getRuntimeGroqKey() && !groq?.apiKey) {
          return res.status(400).json({ message: 'Configure a Groq API key before selecting Groq transcription.' });
        }
      }

      if (payload.provider === 'openrouter') {
        const openRouter = await storage.getChatIntegration('openrouter');
        if (!getRuntimeOpenRouterKey() && !process.env.OPENROUTER_API_KEY && !openRouter?.apiKey) {
          return res.status(400).json({ message: 'Configure an OpenRouter API key before selecting OpenRouter transcription.' });
        }
      }

      const updated = await storage.upsertChatIntegration({
        provider: 'form-transcription',
        enabled: payload.enabled ?? true,
        model: serializeTranscriptionModel(payload.provider, payload.model),
        apiKey: null,
      });
      const settings = await getFormTranscriptionSettings();
      res.json({ ...settings, id: updated.id });
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: 'Validation error', errors: err.issues });
      }
      console.error('[integrations] PUT /api/integrations/form-transcription failed', err);
      res.status(500).json({ message: 'Failed to save transcription settings' });
    }
  });

  // ===============================
  // GoHighLevel Integration Routes
  // ===============================

  app.get('/api/integrations/ghl', requireAdmin, async (req, res) => {
    try {
      const settings = await storage.getIntegrationSettings('gohighlevel');
      if (!settings) {
        return res.json({ provider: 'gohighlevel', apiKey: '', locationId: '', calendarId: '2irhr47AR6K0AQkFqEQl', isEnabled: false });
      }
      res.json({ ...settings, apiKey: settings.apiKey ? '********' : '' });
    } catch (err) {
      console.error('[integrations] GET /api/integrations/ghl failed', err);
      res.status(500).json({ message: 'Failed to load GoHighLevel settings' });
    }
  });

  app.put('/api/integrations/ghl', requireAdmin, async (req, res) => {
    try {
      const { apiKey, locationId, calendarId, isEnabled } = req.body;
      const existingSettings = await storage.getIntegrationSettings('gohighlevel');

      const settingsToSave: any = {
        provider: 'gohighlevel',
        locationId,
        calendarId: calendarId || '2irhr47AR6K0AQkFqEQl',
        isEnabled: isEnabled ?? false,
      };

      if (apiKey && apiKey !== '********') {
        settingsToSave.apiKey = apiKey;
      } else if (existingSettings?.apiKey) {
        settingsToSave.apiKey = existingSettings.apiKey;
      }

      const settings = await storage.upsertIntegrationSettings(settingsToSave);
      res.json({ ...settings, apiKey: settings.apiKey ? '********' : '' });
    } catch (err) {
      sendError(res, err, "Failed to save GHL settings");
    }
  });

  app.post('/api/integrations/ghl/test', requireAdmin, async (req, res) => {
    try {
      const { apiKey, locationId } = req.body;
      let keyToTest = apiKey;
      if (apiKey === '********' || !apiKey) {
        const existingSettings = await storage.getIntegrationSettings('gohighlevel');
        keyToTest = existingSettings?.apiKey;
      }

      if (!keyToTest || !locationId) {
        return res.status(400).json({ success: false, message: 'API key and Location ID are required' });
      }

      const result = await testGHLConnection(keyToTest, locationId);
      res.json(result);
    } catch (err) {
      console.error('[integrations] POST /api/integrations/ghl/test failed', err);
      res.status(500).json({ success: false, message: 'Failed to test GoHighLevel connection' });
    }
  });

  app.get('/api/integrations/ghl/status', async (req, res) => {
    try {
      const settings = await storage.getIntegrationSettings('gohighlevel');
      res.json({ enabled: settings?.isEnabled || false, hasCalendar: !!settings?.calendarId });
    } catch (err) {
      res.json({ enabled: false, hasCalendar: false });
    }
  });

  app.get('/api/integrations/ghl/custom-fields', requireAdmin, async (req, res) => {
    try {
      const settings = await storage.getIntegrationSettings('gohighlevel');
      if (!settings?.isEnabled || !settings.apiKey || !settings.locationId) {
        return res.status(400).json({ success: false, message: 'GHL não está configurado. Configure a API Key e Location ID primeiro.' });
      }
      const result = await getGHLCustomFields(settings.apiKey, settings.locationId);
      res.json(result);
    } catch (err: any) {
      console.error('[integrations] GET /api/integrations/ghl/custom-fields failed', err);
      res.status(500).json({ success: false, message: 'Erro ao buscar custom fields' });
    }
  });

  // ===============================
  // Twilio Integration Routes
  // ===============================

  app.get('/api/integrations/sms', requireAdmin, async (_req, res) => {
    try {
      const settings = await storage.getTwilioSettings();
      if (!settings) {
        return res.json({ enabled: false, accountSid: '', authToken: '', fromPhoneNumber: '', toPhoneNumber: '', toPhoneNumbers: [], notifyOnNewChat: true });
      }
      const recipients = parseRecipients(settings.toPhoneNumbers as string[] | undefined, settings.toPhoneNumber);
      res.json({
        ...settings,
        toPhoneNumbers: recipients,
        toPhoneNumber: recipients[0] || '',
        authToken: settings.authToken ? '********' : '',
      });
    } catch (err) {
      console.error('[integrations] GET /api/integrations/sms failed', err);
      res.status(500).json({ message: 'Failed to load SMS settings' });
    }
  });

  app.put('/api/integrations/sms', requireAdmin, async (req, res) => {
    try {
      const parsed = twilioSettingsSchema.parse(req.body);
      const existingSettings = await storage.getTwilioSettings();

      const accountSid = parsed.accountSid?.trim() || existingSettings?.accountSid;
      const fromPhoneNumber = parsed.fromPhoneNumber?.trim() || existingSettings?.fromPhoneNumber;
      const toPhoneNumbers = parseRecipients(parsed.toPhoneNumbers, parsed.toPhoneNumber || existingSettings?.toPhoneNumber);
      const tokenFromRequest = parsed.authToken && parsed.authToken !== '********' ? parsed.authToken.trim() : undefined;
      const authTokenToPersist = tokenFromRequest || existingSettings?.authToken;
      const enabled = parsed.enabled ?? existingSettings?.enabled ?? false;

      if (enabled && (!accountSid || !authTokenToPersist || !fromPhoneNumber || !toPhoneNumbers.length)) {
        return res.status(400).json({ message: 'All Twilio fields are required to enable notifications' });
      }

      const settingsToSave: any = {
        accountSid,
        fromPhoneNumber,
        toPhoneNumber: toPhoneNumbers[0] || null,
        toPhoneNumbers,
        notifyOnNewChat: parsed.notifyOnNewChat ?? existingSettings?.notifyOnNewChat ?? true,
        enabled,
      };

      if (tokenFromRequest) {
        settingsToSave.authToken = tokenFromRequest;
      } else if (existingSettings?.authToken) {
        settingsToSave.authToken = existingSettings.authToken;
      }

      const settings = await storage.saveTwilioSettings(settingsToSave);
      res.json({ ...settings, authToken: settings.authToken ? '********' : '' });
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: 'Invalid Twilio settings payload', errors: err.issues });
      }
      sendError(res, err, "Failed to save SMS settings");
    }
  });

  app.post('/api/integrations/sms/test', requireAdmin, async (req, res) => {
    try {
      const parsed = twilioSettingsSchema.parse(req.body);
      const existingSettings = await storage.getTwilioSettings();

      const accountSid = parsed.accountSid?.trim() || existingSettings?.accountSid;
      const fromPhoneNumber = parsed.fromPhoneNumber?.trim() || existingSettings?.fromPhoneNumber;
      const toPhoneNumbers = parseRecipients(parsed.toPhoneNumbers, parsed.toPhoneNumber || existingSettings?.toPhoneNumber);
      const tokenToTest = parsed.authToken && parsed.authToken !== '********'
        ? parsed.authToken.trim()
        : existingSettings?.authToken;

      if (!accountSid || !tokenToTest || !fromPhoneNumber || !toPhoneNumbers.length) {
        return res.status(400).json({ success: false, message: 'All fields are required to test Twilio connection' });
      }

      const company = await storage.getCompanySettings();
      const companyName = company?.companyName || 'Skale Club';

      const twilio = await import('twilio');
      const client = twilio.default(accountSid, tokenToTest);

      for (const to of toPhoneNumbers) {
        await client.messages.create({
          body: `Test message from ${companyName} - Your Twilio integration is working!`,
          from: fromPhoneNumber,
          to,
        });
      }

      res.json({ success: true, message: 'Test SMS sent successfully!' });
    } catch (err: any) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ success: false, message: 'Invalid Twilio test payload', errors: err.issues });
      }
      console.error('[integrations] POST /api/integrations/sms/test failed', err);
      res.status(500).json({ success: false, message: 'Failed to send test SMS' });
    }
  });

  // ===============================
  // Google Places Integration Routes
  // ===============================

  app.get('/api/integrations/google-places', requireAdmin, async (_req, res) => {
    try {
      const settings = await storage.getIntegrationSettings('google_places');
      if (!settings) {
        return res.json({ provider: 'google_places', apiKey: '', isEnabled: false, hasKey: false });
      }
      res.json({ ...settings, apiKey: settings.apiKey ? '********' : '', hasKey: !!settings.apiKey });
    } catch (err) {
      console.error('[integrations] GET /api/integrations/google-places failed', err);
      res.status(500).json({ message: 'Failed to load Google Places settings' });
    }
  });

  app.put('/api/integrations/google-places', requireAdmin, async (req, res) => {
    try {
      const { apiKey, isEnabled } = req.body;
      const existingSettings = await storage.getIntegrationSettings('google_places');

      const settingsToSave: any = { provider: 'google_places', isEnabled: isEnabled ?? false };
      if (apiKey && apiKey !== '********') {
        settingsToSave.apiKey = apiKey;
      } else if (existingSettings?.apiKey) {
        settingsToSave.apiKey = existingSettings.apiKey;
      }

      const settings = await storage.upsertIntegrationSettings(settingsToSave);
      res.json({ ...settings, apiKey: settings.apiKey ? '********' : '' });
    } catch (err) {
      sendError(res, err, "Failed to save Google Places settings");
    }
  });

  app.post('/api/integrations/google-places/test', requireAdmin, async (req, res) => {
    try {
      const { apiKey } = req.body;
      const existingSettings = await storage.getIntegrationSettings('google_places');
      let keyToTest = apiKey;
      if (apiKey === '********' || !apiKey) keyToTest = existingSettings?.apiKey;

      if (!keyToTest) return res.status(400).json({ success: false, message: 'API key is required' });

      const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': keyToTest,
          'X-Goog-FieldMask': 'places.id,places.displayName',
        },
        body: JSON.stringify({ textQuery: 'test', pageSize: 1 }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('[integrations] Google Places connection test failed', response.status, errorText);
        return res.status(response.status).json({ success: false, message: `Google Places API error: ${response.status}` });
      }

      try {
        await storage.upsertIntegrationSettings({
          provider: 'google_places',
          apiKey: keyToTest,
          isEnabled: existingSettings?.isEnabled ?? false,
          ...(existingSettings?.locationId ? { locationId: existingSettings.locationId } : {}),
          ...(existingSettings?.calendarId ? { calendarId: existingSettings.calendarId } : {}),
        });
      } catch (saveErr) {
        console.error('[integrations] Google Places key save failed', saveErr);
        return res.status(500).json({ success: false, message: 'API key is valid but failed to save' });
      }

      res.json({ success: true, message: 'Google Places API connection successful' });
    } catch (err) {
      console.error('[integrations] POST /api/integrations/google-places/test failed', err);
      res.status(500).json({ success: false, message: 'Failed to test Google Places connection' });
    }
  });

  // ===============================
  // Xphere Integration Routes (quick 260906-g80)
  // ===============================

  app.get('/api/integrations/xphere', requireAdmin, async (_req, res) => {
    try {
      res.json(toXphereResponse(await storage.getXphereSettings()));
    } catch (err) {
      console.error('[integrations] GET /api/integrations/xphere failed', err);
      res.status(500).json({ message: 'Failed to load Xphere settings' });
    }
  });

  app.put('/api/integrations/xphere', requireAdmin, async (req, res) => {
    try {
      const parsed = xphereSettingsSchema.parse(req.body);
      const existing = await storage.getXphereSettings();
      const keyFromRequest = parsed.apiKey && parsed.apiKey !== XPHERE_MASK ? parsed.apiKey : undefined;

      const patch: Record<string, unknown> = {};
      if (keyFromRequest) {
        let info;
        try {
          info = await validateXphereKey(keyFromRequest);
        } catch (err) {
          return res.status(400).json({ message: sanitizeXphereMessage(err) });
        }
        patch.apiKey = keyFromRequest;
        patch.keyPrefix = keyFromRequest.slice(0, 12);
        patch.xphereOrgId = info.organization.id;
        patch.xphereOrgName = info.organization.name;
        patch.lastValidatedAt = new Date();
        patch.lastErrorAt = null;
        patch.lastErrorCode = null;
      }

      const enabled = parsed.enabled ?? existing?.enabled ?? false;
      if (enabled && !(keyFromRequest || existing?.apiKey)) {
        return res.status(400).json({ message: 'Add and test an Xphere API key before enabling' });
      }

      const bookingEnabled = parsed.bookingEnabled ?? existing?.bookingEnabled ?? false;
      const bookingProfileSlug = parsed.bookingProfileSlug ?? existing?.bookingProfileSlug ?? '';
      const inPersonEventSlug = parsed.inPersonEventSlug ?? existing?.inPersonEventSlug ?? '';
      const onlineEventSlug = parsed.onlineEventSlug ?? existing?.onlineEventSlug ?? '';
      if (bookingEnabled && (!bookingProfileSlug || (!inPersonEventSlug && !onlineEventSlug))) {
        return res.status(400).json({ message: 'Booking needs a profile slug and at least one event slug' });
      }

      const wasEnabled = existing?.enabled ?? false;
      const keepDegraded = existing?.status === 'degraded' && enabled && wasEnabled;
      const status = keepDegraded
        ? 'degraded'
        : enabled
          ? 'enabled'
          : (existing?.xphereOrgId || keyFromRequest ? 'connected' : 'disconnected');

      if (wasEnabled && !enabled) {
        await cancelPendingXphereDeliveries();
      }

      const saved = await storage.saveXphereSettings({
        ...patch,
        enabled,
        status,
        bookingEnabled,
        bookingProfileSlug: bookingProfileSlug || null,
        inPersonEventSlug: inPersonEventSlug || null,
        onlineEventSlug: onlineEventSlug || null,
        visitTypeQuestionId: parsed.visitTypeQuestionId || existing?.visitTypeQuestionId || 'tipoVisita',
        inPersonAnswerValue: parsed.inPersonAnswerValue || existing?.inPersonAnswerValue || 'presencial',
        onlineAnswerValue: parsed.onlineAnswerValue || existing?.onlineAnswerValue || 'online',
        tenantRef: parsed.tenantRef ?? existing?.tenantRef ?? 'skaleclub',
      });
      res.json(toXphereResponse(saved));
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          message: err.issues?.[0]?.message || 'Invalid Xphere settings payload',
          errors: err.issues,
        });
      }
      res.status(400).json({ message: sanitizeXphereMessage(err) });
    }
  });

  app.post('/api/integrations/xphere/test', requireAdmin, async (req, res) => {
    try {
      const bodyKey = typeof req.body?.apiKey === 'string' ? req.body.apiKey.trim() : '';
      const keyFromBody = bodyKey && bodyKey !== XPHERE_MASK ? bodyKey : undefined;
      const existing = await storage.getXphereSettings();
      const key = keyFromBody || existing?.apiKey;
      if (!key) {
        return res.status(400).json({ success: false, message: 'Paste an Xphere API key first' });
      }
      const info = await validateXphereKey(key);
      await storage.saveXphereSettings({
        ...(keyFromBody ? { apiKey: keyFromBody } : {}),
        keyPrefix: key.slice(0, 12),
        xphereOrgId: info.organization.id,
        xphereOrgName: info.organization.name,
        lastValidatedAt: new Date(),
        lastErrorAt: null,
        lastErrorCode: null,
        status: existing?.enabled ? 'enabled' : 'connected',
        enabled: existing?.enabled ?? false,
        bookingEnabled: existing?.bookingEnabled ?? false,
      });
      res.json({
        success: true,
        organization: info.organization,
        message: `Connected to ${info.organization.name}`,
      });
    } catch (err) {
      res.status(400).json({ success: false, message: sanitizeXphereMessage(err) });
    }
  });

  app.get('/api/integrations/xphere/deliveries', requireAdmin, async (req, res) => {
    try {
      const rows = await listXphereDeliveries(Number(req.query.limit) || 20);
      // payload carries lead PII — keep it out of the admin list.
      res.json(rows.map(({ payload: _payload, ...rest }) => rest));
    } catch (err) {
      console.error('[integrations] GET /api/integrations/xphere/deliveries failed', err);
      res.status(500).json({ message: 'Failed to load Xphere deliveries' });
    }
  });

  app.post('/api/integrations/xphere/deliveries/:id/retry', requireAdmin, async (req, res) => {
    try {
      const { payload: _payload, ...row } = await retryXphereDelivery(routeParam(req, "id"));
      res.json(row);
    } catch (err) {
      const message = sanitizeXphereMessage(err);
      res.status(message === 'Delivery not found' ? 404 : 400).json({ message });
    }
  });

  // Cron-guarded (Bearer CRON_SECRET), not admin: reconciles missed completed
  // leads and drains due deliveries. Used when the in-process cron is off.
  app.post('/api/integrations/xphere/sweep', async (req, res) => {
    if (!isAuthorizedCronRequest(req)) {
      return res.status(401).json({ message: 'Unauthorized' });
    }
    try {
      await reconcileMissingXphereDeliveries();
      queueXphereDeliverySweep();
      await recordJobHeartbeat('xphere-sweep', 'ok:external');
      res.json({ ok: true });
    } catch (err) {
      await recordJobHeartbeat('xphere-sweep', `error:${(err as Error).message}`);
      console.error('[integrations] POST /api/integrations/xphere/sweep failed', err);
      res.status(500).json({ message: 'Failed to run Xphere sweep' });
    }
  });

  // ===============================
  // Telegram Integration Routes
  // ===============================

  app.get('/api/integrations/telegram', requireAdmin, async (_req, res) => {
    try {
      const settings = await storage.getTelegramSettings();
      if (!settings) {
        return res.json({ enabled: false, botToken: '', chatId: '' });
      }
      res.json({
        enabled: settings.enabled ?? false,
        botToken: settings.botToken ? '********' : '',
        chatId: settings.chatId ?? '',
      });
    } catch (err) {
      console.error('[integrations] GET /api/integrations/telegram failed', err);
      res.status(500).json({ message: 'Failed to load Telegram settings' });
    }
  });

  app.put('/api/integrations/telegram', requireAdmin, async (req, res) => {
    try {
      const parsed = telegramSettingsSchema.parse(req.body);
      const existingSettings = await storage.getTelegramSettings();

      const tokenFromRequest = parsed.botToken && parsed.botToken !== '********'
        ? parsed.botToken.trim()
        : undefined;
      const botTokenToPersist = tokenFromRequest || existingSettings?.botToken;
      const enabled = parsed.enabled ?? existingSettings?.enabled ?? false;

      // Destinations are a list (SC-07 / MASTER §6). A request may send the
      // array, the legacy single id, or neither (keep what is stored).
      const incomingChatIds = parsed.chatIds
        ?? (parsed.chatId !== undefined ? [parsed.chatId] : undefined);
      const chatIds = incomingChatIds
        ? Array.from(new Set(incomingChatIds.map((id) => id.trim()).filter(Boolean)))
        : (existingSettings?.chatIds?.length
            ? existingSettings.chatIds
            : (existingSettings?.chatId ? [existingSettings.chatId] : []));

      // Reject a malformed destination here rather than discovering it on the
      // first notification, where the only symptom is silence.
      const invalidChatIds = chatIds.filter((id) => !parseTelegramTarget(id));
      if (invalidChatIds.length > 0) {
        return res.status(400).json({
          message: `Invalid chat id(s): ${invalidChatIds.join(', ')}. Use the numeric chat id, optionally with a forum topic as "<chat_id>:<thread_id>".`,
        });
      }

      if (enabled && (!botTokenToPersist || chatIds.length === 0)) {
        return res.status(400).json({ message: 'Bot token and at least one chat ID are required to enable Telegram notifications' });
      }

      const settingsToSave: any = {
        enabled,
        chatIds,
        // Kept in sync for one release so a rollback still has a destination.
        chatId: chatIds[0] ?? null,
      };

      if (tokenFromRequest) {
        settingsToSave.botToken = tokenFromRequest;
      } else if (existingSettings?.botToken) {
        settingsToSave.botToken = existingSettings.botToken;
      }

      const settings = await storage.saveTelegramSettings(settingsToSave);
      res.json({
        enabled: settings.enabled ?? false,
        botToken: settings.botToken ? '********' : '',
        chatId: settings.chatId ?? '',
      });
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: 'Invalid Telegram settings payload', errors: err.issues });
      }
      sendError(res, err, "Failed to save Telegram settings");
    }
  });

  app.post('/api/integrations/telegram/test', requireAdmin, async (req, res) => {
    try {
      const parsed = telegramSettingsSchema.parse(req.body);
      const existingSettings = await storage.getTelegramSettings();

      const botToken = (parsed.botToken && parsed.botToken !== '********')
        ? parsed.botToken.trim()
        : existingSettings?.botToken;
      const incomingChatIds = parsed.chatIds
        ?? (parsed.chatId !== undefined ? [parsed.chatId] : undefined);
      const chatIds = incomingChatIds
        ? Array.from(new Set(incomingChatIds.map((id) => id.trim()).filter(Boolean)))
        : (existingSettings?.chatIds?.length
            ? existingSettings.chatIds
            : (existingSettings?.chatId ? [existingSettings.chatId] : []));

      if (!botToken || chatIds.length === 0) {
        return res.status(400).json({ success: false, message: 'Bot token and at least one chat ID are required to test Telegram connection' });
      }

      const { sendTelegramToAll } = await import('../integrations/telegram.js');
      const result = await sendTelegramToAll(botToken, chatIds, 'Test message from Skale Club - Your Telegram integration is working!');

      // Partial success is reported as success with the failures named: a group
      // the bot has not joined is the single most common misconfiguration, and
      // hiding it behind a generic error is what makes it hard to fix.
      if (!result.success) {
        const detail = result.failures.map((f) => `${f.chatId}: ${f.message}`).join('; ');
        return res.status(400).json({ success: false, message: detail || 'Failed to send test Telegram message' });
      }
      res.json({
        success: true,
        message: result.failures.length === 0
          ? `Test Telegram message sent to ${result.delivered} chat(s)!`
          : `Sent to ${result.delivered} of ${chatIds.length}. Failed: ${result.failures.map((f) => `${f.chatId} (${f.message})`).join('; ')}`,
      });
    } catch (err: any) {
      console.error('[integrations] POST /api/integrations/telegram/test failed', err);
      res.status(500).json({ success: false, message: 'Failed to send test Telegram message' });
    }
  });

  // ===============================
  // Resend (Email) Integration Routes
  // ===============================

  app.get('/api/integrations/email', requireAdmin, async (_req, res) => {
    try {
      const settings = await storage.getResendSettings();
      if (!settings) {
        return res.json({ enabled: false, apiKey: '', fromName: '', fromEmail: '', toEmails: [] });
      }
      res.json({
        enabled: settings.enabled ?? false,
        apiKey: settings.apiKey ? '********' : '',
        fromName: settings.fromName ?? '',
        fromEmail: settings.fromEmail ?? '',
        toEmails: (settings.toEmails as string[] | null) ?? [],
      });
    } catch (err) {
      console.error('[integrations] GET /api/integrations/email failed', err);
      res.status(500).json({ message: 'Failed to load email settings' });
    }
  });

  app.put('/api/integrations/email', requireAdmin, async (req, res) => {
    try {
      const parsed = resendSettingsSchema.parse(req.body);
      const existing = await storage.getResendSettings();

      const keyFromRequest = parsed.apiKey && parsed.apiKey !== '********' ? parsed.apiKey.trim() : undefined;
      const apiKeyToPersist = keyFromRequest || existing?.apiKey || undefined;
      const fromName = parsed.fromName?.trim() ?? existing?.fromName ?? '';
      const fromEmail = parsed.fromEmail?.trim() ?? existing?.fromEmail ?? '';
      const toEmails = parsed.toEmails
        ? parsed.toEmails.map(e => e.trim()).filter(Boolean)
        : ((existing?.toEmails as string[] | null) ?? []);
      const enabled = parsed.enabled ?? existing?.enabled ?? false;

      if (enabled && (!apiKeyToPersist || !fromEmail || toEmails.length === 0)) {
        return res.status(400).json({ message: 'API key, From email and at least one recipient are required to enable email notifications' });
      }

      const settingsToSave: any = {
        enabled,
        fromName: fromName || null,
        fromEmail: fromEmail || null,
        toEmails,
      };
      if (keyFromRequest) {
        settingsToSave.apiKey = keyFromRequest;
      } else if (existing?.apiKey) {
        settingsToSave.apiKey = existing.apiKey;
      }

      const settings = await storage.saveResendSettings(settingsToSave);
      res.json({
        enabled: settings.enabled ?? false,
        apiKey: settings.apiKey ? '********' : '',
        fromName: settings.fromName ?? '',
        fromEmail: settings.fromEmail ?? '',
        toEmails: (settings.toEmails as string[] | null) ?? [],
      });
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: 'Invalid email settings payload', errors: err.issues });
      }
      sendError(res, err, "Failed to save email settings");
    }
  });

  app.post('/api/integrations/email/test', requireAdmin, async (req, res) => {
    try {
      const parsed = resendSettingsSchema.parse(req.body);
      const existing = await storage.getResendSettings();

      const apiKey = (parsed.apiKey && parsed.apiKey !== '********') ? parsed.apiKey.trim() : existing?.apiKey;
      const fromEmail = parsed.fromEmail?.trim() || existing?.fromEmail;
      const fromName = parsed.fromName?.trim() || existing?.fromName;
      const toEmails = (parsed.toEmails && parsed.toEmails.length)
        ? parsed.toEmails.map(e => e.trim()).filter(Boolean)
        : ((existing?.toEmails as string[] | null) ?? []);

      if (!apiKey || !fromEmail || toEmails.length === 0) {
        return res.status(400).json({ success: false, message: 'API key, From email and at least one recipient are required to test email' });
      }

      const { sendEmail } = await import('../integrations/resend.js');
      const result = await sendEmail(
        { apiKey, fromName, fromEmail },
        toEmails,
        'Test email from Skale Club',
        'Your Resend email integration is working. You will receive notifications at this address.'
      );

      if (!result.success) {
        return res.status(400).json({ success: false, message: result.message || 'Failed to send test email' });
      }
      res.json({ success: true, message: 'Test email sent successfully!' });
    } catch (err: any) {
      console.error('[integrations] POST /api/integrations/email/test failed', err);
      res.status(500).json({ success: false, message: 'Failed to send test email' });
    }
  });
}
