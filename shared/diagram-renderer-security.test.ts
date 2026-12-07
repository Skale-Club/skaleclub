import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";

// Resolve the same renderer used by Mermaid, including scoped overrides.
const require = createRequire(import.meta.url);
const requireFromMermaid = createRequire(require.resolve("mermaid"));
const katex = requireFromMermaid("katex") as {
  renderToString(expression: string, options?: Record<string, unknown>): string;
};

test("diagram math ignores inherited trust when rendering links and images", () => {
  const inheritedOptions = Object.assign(Object.create({ trust: true }), { throwOnError: false });
  const link = katex.renderToString(String.raw`\href{javascript:alert(1)}{Click}`, inheritedOptions);
  assert.doesNotMatch(link, /<a\b[^>]*\bhref=["']javascript:/i);
  const image = katex.renderToString(String.raw`\includegraphics{https://example.invalid/image.png}`, inheritedOptions);
  assert.doesNotMatch(image, /<img\b[^>]*\bsrc=/i);
});

test("diagram math still renders formulas and explicitly trusted links", () => {
  assert.match(katex.renderToString("x^2 + y^2"), /class="katex/);
  const link = katex.renderToString(String.raw`\href{https://example.com/}{Example}`, { trust: true });
  assert.match(link, /href="https:\/\/example\.com\/"/);
});
