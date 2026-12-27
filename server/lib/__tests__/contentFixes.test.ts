import test from "node:test";
import assert from "node:assert/strict";
import { arrangeGameLinks } from "../contentFixes.js";

const config = {
  avatarUrl: "",
  title: "Skale Club",
  description: "",
  socialLinks: [],
  links: [
    { id: "a", title: "SimulaGol", url: "https://simulagol.com/", order: 0, featured: true, iconBare: true, clickCount: 3, colors: { background: "#16191f" } },
    { id: "b", title: "Brasil Showdown", url: "https://brasilshowdown.com/", order: 1, featured: true, iconBare: true, clickCount: 2, colors: { background: "#121d4a" } },
    { id: "c", title: "Book a strategy call", url: "/contact", order: 2, featured: true },
    { id: "d", title: "Our apps", url: "/apps", order: 3 },
  ],
};

test("arrangeGameLinks keeps SimulaGol first and moves Brasil Showdown below the strategy call", () => {
  const { links } = arrangeGameLinks(config);
  assert.deepEqual(links.map((l) => [l.id, l.order]), [["a", 0], ["c", 1], ["b", 2], ["d", 3]]);
  assert.deepEqual(links[0].colors, { background: "#053976", text: "#ffffff", accent: "#f5c400" });
  assert.equal(links[0].clickCount, 3);
});

test("arrangeGameLinks makes Brasil Showdown an ordinary link and is idempotent", () => {
  const once = arrangeGameLinks(config);
  const showdown = once.links[2];
  assert.equal(showdown.featured, false);
  assert.equal(showdown.iconBare, false);
  assert.equal("colors" in showdown, false);
  assert.equal(showdown.clickCount, 2);
  assert.deepEqual(arrangeGameLinks(once), once);
});
