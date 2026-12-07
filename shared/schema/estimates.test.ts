import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { estimateServiceItemSchema, insertEstimateSchema } from "./estimates.js";

const legacy = { type: "custom", title: "Website", description: "Build three pages", price: "$500", features: ["Contact form"], order: 0 } as const;
const reference = { url: "https://examples.test/design", title: "Website reference", thumbnailUrl: "https://examples.test/preview.png", titlePt: "Site de referência" };
const comparison = {
  columns: [{ label: "Starter", price: "$500" }, { label: "Plus", price: "$900" }],
  rows: [{ label: "Pages", values: ["3 pages", "6 pages"], valuesPt: ["3 páginas", "6 páginas"] }],
};

test("legacy estimates and optional reference/comparison data parse without losing fields", () => {
  assert.deepEqual(estimateServiceItemSchema.parse(legacy), legacy);
  const catalog = { ...legacy, type: "catalog", sourceId: 2, reference };
  assert.deepEqual(estimateServiceItemSchema.parse(catalog), catalog);
  const service = { ...legacy, price: "", comparison };
  assert.deepEqual(insertEstimateSchema.parse({ clientName: "Example", slug: "example", services: [service] }).services, [service]);
  assert.equal(estimateServiceItemSchema.safeParse({ ...legacy, price: "" }).success, false);
  assert.equal(estimateServiceItemSchema.safeParse({ ...catalog, comparison }).success, false);
  // MCP tools publish this same schema as JSON Schema for their clients.
  assert.doesNotThrow(() => z.toJSONSchema(estimateServiceItemSchema, { io: "input", target: "draft-7" }));
});

test("website references only accept absolute HTTP and HTTPS targets and thumbnails", () => {
  const invalid = ["javascript:alert(1)", "data:image/png;base64,AAAA", "file:///tmp/a", "//example.com", "https:///example.com", "https://a:b@example.com", "https://example.com/a\\b"];
  for (const url of invalid) {
    assert.equal(estimateServiceItemSchema.safeParse({ ...legacy, reference: { ...reference, url } }).success, false, url);
    assert.equal(estimateServiceItemSchema.safeParse({ ...legacy, reference: { ...reference, thumbnailUrl: url } }).success, false, url);
  }
  assert.ok(estimateServiceItemSchema.safeParse({ ...legacy, reference: { ...reference, url: "http://127.0.0.1:3000/demo" } }).success);
});

test("comparisons require two priced columns, at least one row, and two values per row", () => {
  const cases = [
    { ...comparison, columns: comparison.columns.slice(0, 1) },
    { ...comparison, columns: [...comparison.columns, comparison.columns[0]] },
    { ...comparison, columns: [{ label: "Starter", price: "" }, comparison.columns[1]] },
    { ...comparison, rows: [] },
    { ...comparison, rows: Array.from({ length: 13 }, () => comparison.rows[0]) },
    { ...comparison, rows: [{ label: "Pages", values: ["3 pages"] }] },
    { ...comparison, rows: [{ label: "Pages", values: ["", "6 pages"] }] },
    { ...comparison, rows: [{ label: "Pages", values: ["3 pages", "6 pages"], valuesPt: ["3 páginas"] }] },
  ];
  for (const invalid of cases) assert.equal(estimateServiceItemSchema.safeParse({ ...legacy, comparison: invalid }).success, false);
});
