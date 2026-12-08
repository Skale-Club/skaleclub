import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { CompanySettings } from "#shared/schema.js";
import { injectSeo } from "./inject.js";
import type { RouteResolution } from "./routes.js";
import {
  estimateDisplayName,
  estimatePreviewSvg,
  estimatePreviewText,
  layoutTitle,
  renderEstimatePreviewPng,
  type EstimatePreviewRow,
} from "./estimatePreview.js";

const template = readFileSync(path.resolve("client/index.html"), "utf8");
const settings = { companyName: "Skale Club", pageSlugs: null, socialLinks: [] } as unknown as CompanySettings;
const open: EstimatePreviewRow = { slug: "mghernandezelectric", name: "MG Hernandez Electric", gated: false, version: "abc123" };
const gated: EstimatePreviewRow = { slug: "secret-co", name: "", gated: true, version: "def456" };
const route = (estimate: EstimatePreviewRow | null): RouteResolution => ({
  status: 200,
  noindex: true,
  landing: null,
  alternate: null,
  blog: null,
  estimate,
});
const meta = (html: string, attr: "property" | "name", key: string) =>
  new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`).exec(html)?.[1];

test("the display name follows the proposal page: company, then contact, then client", () => {
  assert.equal(estimateDisplayName({ companyName: " MG Hernandez Electric ", contactName: "Lisa", clientName: "x" }), "MG Hernandez Electric");
  assert.equal(estimateDisplayName({ companyName: "  ", contactName: "Lisa Hernandez", clientName: "x" }), "Lisa Hernandez");
  assert.equal(estimateDisplayName({ companyName: null, contactName: null, clientName: "Acme" }), "Acme");
});

test("a proposal link previews the proposal's own name and image, and stays noindex", () => {
  const html = injectSeo(template, "/e/mghernandezelectric", { settings, route: route(open) });
  assert.equal(meta(html, "property", "og:title"), "Proposal for MG Hernandez Electric");
  assert.equal(meta(html, "property", "og:description"), "Proposal from Skale Club");
  assert.equal(meta(html, "name", "twitter:title"), "Proposal for MG Hernandez Electric");
  assert.match(html, /<title>Proposal for MG Hernandez Electric<\/title>/);
  assert.equal(
    meta(html, "property", "og:image"),
    "https://skale.club/api/estimates/slug/mghernandezelectric/preview.png?v=abc123",
  );
  assert.equal(meta(html, "property", "og:image:width"), "1200");
  assert.equal(meta(html, "property", "og:image:height"), "630");
  assert.equal(meta(html, "name", "robots"), "noindex, nofollow");
  assert.equal(meta(html, "property", "og:url"), undefined);
});

test("a gated proposal never puts its name in the preview", () => {
  const html = injectSeo(template, "/e/secret-co", { settings, route: route(gated) });
  assert.equal(meta(html, "property", "og:title"), "Proposal from Skale Club");
  assert.doesNotMatch(html, /secret co/i);
  assert.deepEqual(estimatePreviewText(gated, "Skale Club"), {
    title: "Proposal from Skale Club",
    description: "Open the proposal from Skale Club.",
  });
  assert.doesNotMatch(estimatePreviewSvg(gated, "Skale Club"), /PROPOSAL FOR/);
});

test("an unknown slug keeps the site's default preview", () => {
  const html = injectSeo(template, "/e/nope", { settings, route: route(null) });
  assert.doesNotMatch(meta(html, "property", "og:image") ?? "", /preview\.png/);
});

test("titles wrap on words, shrink to fit and never exceed three lines", () => {
  assert.deepEqual(layoutTitle("MG Hernandez Electric"), { size: 96, lines: ["MG Hernandez", "Electric"] });
  const long = layoutTitle("Northern California Residential and Commercial Electrical Contractors of the Greater Bay Area Incorporated");
  assert.ok(long.lines.length <= 3);
  assert.ok(long.size < 96);
  const huge = layoutTitle("word ".repeat(200));
  assert.equal(huge.lines.length, 3);
  assert.ok(huge.lines[2].endsWith("…"));
});

test("names are escaped in the SVG", () => {
  const svg = estimatePreviewSvg({ ...open, name: `Smith & Sons <"Roofing">` }, "Skale Club");
  assert.match(svg, />Smith &amp; Sons</);
  assert.match(svg, />&lt;&quot;Roofing&quot;&gt;</);
  assert.doesNotMatch(svg, /<"Roofing">/);
});

test("the preview renders to a 1200x630 PNG", () => {
  const png = renderEstimatePreviewPng(open, "Skale Club");
  assert.deepEqual([...png.subarray(1, 4)], [0x50, 0x4e, 0x47]);
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
});
