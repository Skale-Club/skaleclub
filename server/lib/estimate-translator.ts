/**
 * Estimate translator — populates PT fields on EstimateServiceItem[] using
 * the active AI provider (Gemini via OpenAI-compat). Reuses the same client
 * factory and prompt style as server/routes/translate.ts.
 *
 * Idempotent: services where all PT fields are already populated are skipped.
 */

import { estimateComparisonSchema, estimateReferenceSchema, type EstimateServiceItem } from "../../shared/schema/estimates.js";

// Fields on a service item that have an EN → PT pair.
const FIELD_PAIRS = [
  ["title", "titlePt"],
  ["subtitle", "subtitlePt"],
  ["description", "descriptionPt"],
  ["price", "pricePt"],
  ["section", "sectionPt"],
] as const;

type TranslateEstimateFields = (prompt: string) => Promise<string>;

async function createEstimateTranslator(): Promise<TranslateEstimateFields> {
  const { getActiveAIClient } = await import("./ai-provider.js");
  const provider = await getActiveAIClient();
  if (!provider || !provider.client) throw new Error("No active AI provider configured. Set up Gemini/OpenAI in Admin → Integrations.");
  const { client, model } = provider;
  return async (prompt) => {
    const completion = await client.chat.completions.create({
      model,
      messages: [{ role: "user", content: prompt }],
      temperature: 0.3,
    });
    return completion.choices[0]?.message?.content?.trim() ?? "{}";
  };
}

function hasText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function slideTranslationPayload(service: EstimateServiceItem): Record<string, string> {
  const payload: Record<string, string> = {};
  const add = (key: string, en: string | undefined, pt: string | undefined) => {
    if (hasText(en) && !hasText(pt)) payload[key] = en;
  };
  if (service.reference) {
    add("referenceTitle", service.reference.title, service.reference.titlePt);
    add("referenceCaption", service.reference.caption, service.reference.captionPt);
  }
  if (service.type === "custom" && service.comparison) {
    service.comparison.columns.forEach((column, index) => {
      add(`option${index}Label`, column.label, column.labelPt);
      add(`option${index}Price`, column.price, column.pricePt);
    });
    service.comparison.rows.forEach((row, index) => {
      add(`row${index}Label`, row.label, row.labelPt);
      add(`row${index}Left`, row.values[0], row.valuesPt?.[0]);
      add(`row${index}Right`, row.values[1], row.valuesPt?.[1]);
    });
  }
  return payload;
}

function applySlideTranslations(service: EstimateServiceItem, translations: Record<string, unknown>): EstimateServiceItem {
  const text = (key: string, existing?: string) => {
    const value = translations[key];
    return hasText(existing) ? existing : hasText(value) ? value.trim() : undefined;
  };
  let next = service;
  if (service.reference) {
    const reference = estimateReferenceSchema.safeParse({
      ...service.reference,
      titlePt: text("referenceTitle", service.reference.titlePt),
      captionPt: text("referenceCaption", service.reference.captionPt),
    });
    if (reference.success) next = { ...service, reference: reference.data };
  }
  if (next.type === "custom" && next.comparison) {
    const comparison = estimateComparisonSchema.safeParse({
      columns: next.comparison.columns.map((column, index) => ({
        ...column,
        labelPt: text(`option${index}Label`, column.labelPt),
        pricePt: text(`option${index}Price`, column.pricePt),
      })),
      rows: next.comparison.rows.map((row, index) => {
        const left = text(`row${index}Left`, row.valuesPt?.[0]);
        const right = text(`row${index}Right`, row.valuesPt?.[1]);
        return { ...row, labelPt: text(`row${index}Label`, row.labelPt), valuesPt: left && right ? [left, right] : row.valuesPt };
      }),
    });
    if (comparison.success) next = { ...next, comparison: comparison.data };
  }
  return next;
}

/**
 * Translate the EN fields of selected services into Brazilian Portuguese.
 * - onlyIndexes omitted → translate every service that needs it
 * - returns a NEW services array (does not mutate input)
 * - services already fully translated are returned unchanged
 */
export async function translateServicesToPt(
  services: EstimateServiceItem[],
  onlyIndexes?: number[],
  requestTranslation?: TranslateEstimateFields,
): Promise<{ services: EstimateServiceItem[]; translatedCount: number; skippedCount: number }> {
  let translate = requestTranslation;
  const out = [...services];
  let translatedCount = 0;
  let skippedCount = 0;

  const targets = (onlyIndexes ?? services.map((_, i) => i)).filter(
    (i) => i >= 0 && i < services.length,
  );

  for (const idx of targets) {
    const svc = out[idx];
    const extraPayload = slideTranslationPayload(svc);
    const payload: Record<string, string | string[]> = { ...extraPayload };
    for (const [enField, ptField] of FIELD_PAIRS) {
      const v = svc[enField];
      if (hasText(v) && !hasText(svc[ptField])) payload[enField] = v;
    }
    const featureIndexes = svc.features.flatMap((feature, index) =>
      hasText(feature) && !hasText(svc.featuresPt?.[index]) ? [index] : []);
    if (featureIndexes.length) payload.features = featureIndexes.map((index) => svc.features[index]);

    if (Object.keys(payload).length === 0) {
      skippedCount++;
      continue;
    }

    const prompt = [
      "Translate the following English service-item fields to Brazilian Portuguese (pt-BR).",
      "",
      "STRICT RULES:",
      '- Preserve pipes (|) exactly. Never replace them with em-dashes (—) or hyphens (-).',
      "- Preserve every URL exactly, including its protocol, path, query parameters and fragment.",
      "- Preserve all dollar amounts, percentages, and numeric values as-is (e.g. $600/month becomes $600/mês).",
      '- Preserve brand names exactly: Vita Cell, Skale Club, Xphere, Xkedule, ManyChat, Twilio, Google, Meta, Instagram, Facebook, WhatsApp, SMS, ChatGPT, Perplexity, MedSpa.',
      "- Translate 'month' to 'mês', 'setup' stays 'setup', 'hosting' to 'hospedagem'.",
      "- Never write 'pagamento único', 'template', 'pré-pronto' or 'comprovado'. If the source says 'one-time', drop it and keep only the price.",
      "- Tone: warm, confident, professional. Same voice as the English source.",
      "- For 'section' values use these exact translations: Foundation→Base, Growth Engine→Motor de Crescimento, Must Have→Essencial.",
      "",
      "Return ONLY a JSON object with the SAME keys as the input, values translated. For the 'features' key, return an array of the same length, each element translated.",
      "Do not add explanations or markdown fences. Pure JSON.",
      "",
      "Input:",
      JSON.stringify(payload, null, 2),
    ].join("\n");

    translate ??= await createEstimateTranslator();
    const responseText = await translate(prompt);
    let translated: Record<string, unknown> = {};
    try {
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (jsonMatch) translated = JSON.parse(jsonMatch[0]);
    } catch {
      // Skip this service on parse failure; surface count in result
      skippedCount++;
      continue;
    }

    // Merge translated PT fields onto the service item
    const merged: EstimateServiceItem = { ...svc };
    for (const [enField, ptField] of FIELD_PAIRS) {
      const v = translated[enField];
      if (Object.hasOwn(payload, enField) && hasText(v)) merged[ptField] = v;
    }
    const features = translated.features;
    if (
      featureIndexes.length > 0 && Array.isArray(features) &&
      features.length === featureIndexes.length && features.every(hasText)
    ) {
      const featuresPt = svc.features.map((_, index) => svc.featuresPt?.[index] ?? "");
      featureIndexes.forEach((index, translationIndex) => { featuresPt[index] = features[translationIndex]; });
      merged.featuresPt = featuresPt;
    }
    const slideTranslations = Object.fromEntries(Object.keys(extraPayload).map((key) => [key, translated[key]]));
    out[idx] = applySlideTranslations(merged, slideTranslations);
    translatedCount++;
  }

  return { services: out, translatedCount, skippedCount };
}
