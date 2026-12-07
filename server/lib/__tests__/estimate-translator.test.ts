import assert from "node:assert/strict";
import test from "node:test";
import type { EstimateServiceItem } from "../../../shared/schema/estimates.js";
import { translateServicesToPt } from "../estimate-translator.js";

const service: EstimateServiceItem = {
  type: "custom", order: 0, title: "Website refresh", titlePt: "Atualização do site",
  description: "Three pages", descriptionPt: "Três páginas", price: "$500", pricePt: "$500",
  features: ["Contact page", "Mobile layout"], featuresPt: ["Página de contato", "Layout para celular"],
};

function payload(prompt: string): Record<string, unknown> {
  return JSON.parse(prompt.split("\nInput:\n")[1]);
}

test("translating a newly added reference preserves the existing Portuguese service copy", async () => {
  const url = "https://example.test/reference?view=site#sample";
  const reference = { url, title: "Sample site", caption: `See ${url}` };
  const original = { ...service, reference };
  const result = await translateServicesToPt([original], undefined, async (prompt) => {
    assert.match(prompt, /Preserve every URL exactly/);
    assert.deepEqual(payload(prompt), { referenceTitle: reference.title, referenceCaption: reference.caption });
    return JSON.stringify({
      referenceTitle: "Site de exemplo", referenceCaption: `Confira ${url}`,
      title: "Overwrite attempt", description: "Overwrite attempt", price: "$900",
      features: ["Overwrite attempt", "Overwrite attempt"], url: "https://example.test/overwrite",
    });
  });

  assert.deepEqual(result.services, [{ ...service, reference: { ...reference, titlePt: "Site de exemplo", captionPt: `Confira ${url}` } }]);
  assert.equal(result.translatedCount, 1);
  const skipped = await translateServicesToPt(result.services, undefined, async () => assert.fail("All output already translated"));
  assert.deepEqual(skipped, { services: result.services, translatedCount: 0, skippedCount: 1 });
});

test("translates only missing feature entries and keeps the existing positions", async () => {
  const partial = { ...service, titlePt: undefined, featuresPt: ["Página de contato", ""] };
  const result = await translateServicesToPt([partial], undefined, async (prompt) => {
    assert.deepEqual(payload(prompt), { title: "Website refresh", features: ["Mobile layout"] });
    return JSON.stringify({ title: "Atualização do site", features: ["Layout para celular"] });
  });
  assert.deepEqual(result.services, [service]);
});
