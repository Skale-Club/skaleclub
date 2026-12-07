import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdir } from "node:fs/promises";
import express from "express";
import { chromium, firefox, webkit, type BrowserType, type Page } from "playwright";
import type { Estimate, EstimateServiceItem } from "#shared/schema.js";
import { createEstimatesHarness } from "../server/routes/__tests__/helpers/estimatesHarness.js";
import { listen } from "../server/routes/__tests__/helpers/whiteboardsHarness.js";

const engines: Record<string, BrowserType> = { chromium, firefox, webkit };
const dist = path.resolve("dist/public");
const screenshots = path.resolve("artifacts/estimate-ui");

async function capture(page: Page, engine: string, name: string) {
  if (!process.env.CI && !process.env.E2E_SCREENSHOTS) return;
  // A visible locator can match while the slide is still entering the viewport.
  await page.waitForFunction(() => {
    const slide = document.querySelector("[data-testid='estimate-screen-slide'] > .estimate-slide");
    if (!slide) return false;
    const { opacity, transform } = getComputedStyle(slide);
    const offset = transform === "none" ? 0 : new DOMMatrixReadOnly(transform).m42;
    return opacity === "1" && Math.abs(offset) < 0.5;
  }, undefined, { timeout: 10_000 });
  await mkdir(screenshots, { recursive: true });
  await page.screenshot({ path: path.join(screenshots, `${engine}-${name}.png`), animations: "disabled" });
}

function comparisonServices(baseUrl: string): EstimateServiceItem[] {
  return [
    {
      type: "custom", title: "Website refresh", subtitle: "OPTION A", description: `Refresh the existing site with three service pages. See the project notes at ${baseUrl}/reference-demo.`,
      price: "$1,200 one-time", features: ["Three responsive pages", "Contact form"], order: 0,
      reference: { url: `${baseUrl}/reference-demo`, thumbnailUrl: `${baseUrl}/reference-preview.svg`, title: "Northside Workshop", titlePt: "Oficina Northside", caption: "Example of a compact service website." },
    },
    {
      type: "catalog", sourceId: 1, title: "Complete rebuild", description: "Rebuild the site and move the existing content.",
      price: "$2,400 one-time", features: [], order: 1,
      reference: { url: `${baseUrl}/reference-demo`, thumbnailUrl: `${baseUrl}/missing-preview.png`, title: "Eastwood Studio" },
    },
    {
      type: "custom", title: "Compare the website options", description: "Both options include a handover after launch.", price: "", features: [], order: 2,
      reference: { url: `${baseUrl}/reference-demo`, title: "Comparison guide" },
      comparison: {
        columns: [{ label: "Website refresh", price: "$1,200" }, { label: "Complete rebuild", price: "$2,400" }],
        rows: [
          { label: "Pages", values: ["3 pages", "6 pages"], valuesPt: ["3 páginas", "6 páginas"] },
          { label: "Content", values: ["Keep existing copy", "Reorganize and move existing copy"] },
          { label: "Training", values: ["Recorded handover", "Recorded handover and live walkthrough"] },
        ],
      },
    },
  ];
}

for (const engine of (process.env.E2E_BROWSERS || "chromium").split(",")) {
  test(`estimate cards and comparison survive editing and render on desktop and mobile (${engine})`, { timeout: 120_000 }, async () => {
    const { app, rows } = createEstimatesHarness();
    app.get("/reference-demo", (_req, res) => res.type("html").send("<title>Mock website reference</title><h1>Mock website reference</h1>"));
    app.get("/reference-preview.svg", (_req, res) => res.type("image/svg+xml").send(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540">
        <rect width="960" height="540" fill="#f5f1e7"/><rect width="960" height="66" fill="#193735"/>
        <text x="55" y="43" fill="white" font-family="sans-serif" font-size="26">NORTHSIDE WORKSHOP</text>
        <rect x="55" y="112" width="850" height="330" rx="18" fill="#2d5753"/>
        <text x="105" y="248" fill="white" font-family="sans-serif" font-weight="bold" font-size="62">Built for everyday work.</text>
        <rect x="105" y="290" width="190" height="54" rx="8" fill="#b7e8d0"/><text x="130" y="325" fill="#193735" font-family="sans-serif" font-size="22">Our services</text>
      </svg>`,
    ));
    app.get("/missing-preview.png", (_req, res) => res.sendStatus(404));
    app.all(/^\/api\//, (_req, res) => res.json([]));
    app.use(express.static(dist, { index: false }));
    app.get(/.*/, (_req, res) => res.sendFile(path.join(dist, "index.html")));

    const { server, baseUrl } = await listen(app);
    try {
      const browser = await engines[engine].launch();
      try {
        const adminContext = await browser.newContext({ viewport: { width: 1440, height: 950 }, extraHTTPHeaders: { "x-test-admin": "1" } });
        const services = comparisonServices(baseUrl);
        const created = await adminContext.request.post(`${baseUrl}/api/estimates`, {
          data: { clientName: "Demo Client", companyName: "Demo Workshop", accessCode: "demo-code", services },
        });
        assert.equal(created.status(), 201);
        const estimate = (await created.json()) as Estimate;
        assert.deepEqual(estimate.services, services);

        const admin = await adminContext.newPage();
        await admin.goto(`${baseUrl}/admin/estimates`);
        await admin.getByRole("button", { name: "Edit estimate", exact: true }).click();
        const dialog = admin.getByRole("dialog", { name: "Edit Estimate" });
        const referenceRow = dialog.getByTestId("estimate-service-row-0");
        const compareRow = dialog.getByTestId("estimate-service-row-2");
        assert.equal(await referenceRow.getByLabel("Website URL", { exact: true }).inputValue(), `${baseUrl}/reference-demo`);
        await referenceRow.getByLabel("Reference caption (optional)").fill("Example of a compact, accessible service website.");
        await compareRow.getByLabel("Option 1 price", { exact: true }).fill("$1,250");
        await compareRow.getByLabel("Row 1 option 1 details", { exact: true }).fill("3 custom pages");
        await compareRow.getByLabel("Reference caption (optional)").fill("An example to review alongside both options.");
        const [updated] = await Promise.all([
          admin.waitForResponse((response) => response.url() === `${baseUrl}/api/estimates/${estimate.id}` && response.request().method() === "PUT"),
          dialog.getByRole("button", { name: "Save Changes", exact: true }).click(),
        ]);
        assert.equal(updated.status(), 200);
        await dialog.waitFor({ state: "hidden" });
        const saved = rows.get(estimate.id)!;
        assert.equal(saved.services[0].reference?.titlePt, "Oficina Northside");
        const comparison = saved.services[2].comparison;
        assert.equal(comparison?.columns[0].price, "$1,250");
        assert.deepEqual(comparison?.rows[0].valuesPt, ["3 páginas", "6 páginas"]);
        assert.equal(saved.services[2].reference?.caption, "An example to review alongside both options.");

        const desktopContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
        const desktop = await desktopContext.newPage();
        const proposal = `${baseUrl}/e/${estimate.slug}?preview`;
        const gated = await desktop.request.get(`${baseUrl}/api/estimates/slug/${estimate.slug}`);
        assert.equal(gated.status(), 200);
        assert.equal("services" in await gated.json(), false);
        await desktop.goto(`${proposal}#2`);
        await desktop.getByRole("heading", { name: "Enter access code" }).waitFor();
        assert.equal(await desktop.getByTestId("estimate-reference-card").count(), 0);
        await desktop.getByRole("textbox", { name: "Enter access code" }).fill("demo-code");
        await desktop.getByRole("button", { name: "Unlock Proposal" }).click();
        await desktop.getByRole("heading", { name: "Project options" }).waitFor();

        const screen = desktop.getByTestId("estimate-screen-slide");
        await desktop.keyboard.press("ArrowRight");
        const link = screen.getByRole("link", { name: "View website: Northside Workshop" });
        await link.waitFor();
        assert.equal(await link.getAttribute("href"), `${baseUrl}/reference-demo`);
        assert.equal(await link.getAttribute("target"), "_blank");
        assert.match(await link.getAttribute("rel") ?? "", /\bnoopener\b.*\bnoreferrer\b/);
        const thumbnail = link.locator("img");
        assert.equal(await thumbnail.getAttribute("alt"), "Northside Workshop website preview");
        await desktop.waitForFunction(() => {
          const image = document.querySelector<HTMLImageElement>("[data-testid='estimate-screen-slide'] [data-testid='estimate-reference-card'] img");
          return image?.complete && image.naturalWidth > 0;
        });
        assert.equal(await screen.getByRole("link", { name: `${baseUrl}/reference-demo`, exact: true }).getAttribute("href"), `${baseUrl}/reference-demo`);
        await capture(desktop, engine, "desktop-reference");

        await link.focus();
        await desktop.keyboard.press("ArrowRight");
        assert.match(desktop.url(), /#3$/);
        const [popup] = await Promise.all([desktopContext.waitForEvent("page"), desktop.keyboard.press("Enter")]);
        try {
          await popup.getByRole("heading", { name: "Mock website reference" }).waitFor();
          assert.equal(await popup.evaluate(() => window.opener === null), true);
        } finally {
          await popup.close();
        }
        await desktop.getByRole("button", { name: "Go to section 4" }).click();
        const fallback = screen.getByRole("link", { name: "View website: Eastwood Studio" });
        await fallback.getByTestId("estimate-reference-fallback").waitFor();
        assert.equal(await fallback.locator("img").count(), 0);
        await desktop.getByRole("button", { name: "Go to section 5" }).click();
        const table = screen.getByRole("table", { name: "Compare the website options" });
        await table.getByText("$1,250", { exact: true }).waitFor();
        assert.equal(await table.getByText("$2,400", { exact: true }).isVisible(), true);
        assert.equal(await table.getByText("3 custom pages", { exact: true }).isVisible(), true);
        const comparisonLink = screen.getByRole("link", { name: "View website: Comparison guide" });
        await comparisonLink.waitFor();
        assert.equal(await comparisonLink.getAttribute("href"), `${baseUrl}/reference-demo`);
        assert.equal(await comparisonLink.getByText("An example to review alongside both options.").isVisible(), true);
        assert.equal(await desktop.getByRole("button", { name: "Go to section 5" }).getAttribute("aria-current"), "step");
        assert.equal(await desktop.getByRole("button", { name: /^Go to section / }).count(), 6);
        await capture(desktop, engine, "desktop-comparison");
        await desktop.emulateMedia({ media: "print" });
        await desktop.getByTestId("estimate-print-deck").getByRole("table", { name: "Compare the website options" }).waitFor();
        assert.equal(await screen.isVisible(), false);

        const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
        const mobile = await mobileContext.newPage();
        await mobile.goto(`${proposal}#3`);
        await mobile.getByRole("textbox", { name: "Enter access code" }).fill("demo-code");
        await mobile.getByRole("button", { name: "Unlock Proposal" }).click();
        const mobileScreen = mobile.getByTestId("estimate-screen-slide");
        const mobileLink = mobileScreen.getByRole("link", { name: "View website: Northside Workshop" });
        await mobileLink.waitFor();
        await mobileLink.scrollIntoViewIfNeeded();
        await capture(mobile, engine, "mobile-reference");
        await mobile.getByRole("button", { name: "Go to section 5" }).click();
        const mobileTable = mobileScreen.getByRole("table", { name: "Compare the website options" });
        await mobileTable.waitFor();
        assert.equal(await mobileTable.evaluate((element) => {
          const box = element.getBoundingClientRect();
          return box.left >= 0 && box.right <= innerWidth && element.scrollWidth <= element.clientWidth + 1;
        }), true);
        await capture(mobile, engine, "mobile-comparison");
        await mobile.getByRole("switch", { name: "Switch to Portuguese" }).click();
        await mobileTable.getByText("3 páginas", { exact: true }).waitFor();
        assert.equal(await mobileTable.getByText("Recorded handover", { exact: true }).isVisible(), true);

        const legacy = await adminContext.request.post(`${baseUrl}/api/estimates`, {
          data: { clientName: "Legacy Workshop", services: [{ type: "custom", title: "Consultation", description: "A one-hour consultation.", price: "$100", features: [], order: 0 }] },
        });
        assert.equal(legacy.status(), 201);
        const old = (await legacy.json()) as Estimate;
        await mobile.goto(`${baseUrl}/e/${old.slug}?preview#2`);
        await mobile.getByRole("heading", { name: "We help businesses grow smarter." }).waitFor();
        await mobile.getByRole("button", { name: "Go to section 3" }).click();
        await mobileScreen.getByText("$100", { exact: true }).waitFor();
      } finally {
        await browser.close();
      }
    } finally {
      server.close();
      server.closeAllConnections();
    }
  });
}
