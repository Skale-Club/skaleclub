import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import sharp from 'sharp';

const directory = path.resolve(process.env.ESTIMATE_REVIEW_DIR || 'artifacts/estimate-review');
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({ headless: true });
const manifest = [];
try {
  if (process.env.ESTIMATE_REVIEW_MODE === 'proposal-review') {
    const url = new URL(process.env.ESTIMATE_REVIEW_URL || '');
    if (url.protocol !== 'https:' || url.hostname !== 'skale.club' || !url.pathname.startsWith('/e/')) throw new Error('Review requires a public Skale Club estimate URL.');
    url.searchParams.set('preview', '1');
    for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
      const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
      await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 45_000 });
      await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 20_000 });
      // Review every slide with the viewer's native navigation, including cover/intro.
      for (let index = 0; index < 7; index++) {
        await page.waitForTimeout(800);
        const screenshot = `proposal-${viewport.width}-${index}.png`;
        await page.screenshot({ path: path.join(directory, screenshot) });
        manifest.push({ viewport, index, screenshot });
        const next = page.getByRole('button', { name: /next|próxim/i }).last();
        if (!(await next.count()) || await next.isDisabled()) break;
        await next.click();
      }
      await page.close();
    }
  } else {
    const references = [
      { name: 'essential-website', url: 'https://mesa-pilot.skale-microsites-preview.pages.dev/' },
      { name: 'custom-website', url: 'https://vitacellmedicalspa.com/' },
    ];
    for (const reference of references) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1 });
      const response = await page.goto(reference.url, { waitUntil: 'domcontentloaded', timeout: 45_000 });
      if (!response?.ok()) throw new Error(`Reference unavailable: ${reference.name}`);
      await page.waitForFunction(() => (document.body.innerText || '').trim().length > 100, { timeout: 25_000 });
      await page.evaluate(async () => { await document.fonts.ready; });
      await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});
      await page.waitForTimeout(1500);
      const screenshot = await page.screenshot({ path: path.join(directory, reference.name + '.png') });
      const thumbnail = reference.name + '.webp';
      await sharp(screenshot).resize(1200, 800, { fit: 'cover' }).webp({ quality: 86 }).toFile(path.join(directory, thumbnail));
      manifest.push({ ...reference, title: await page.title(), thumbnail });
      await page.close();
    }
  }
  await writeFile(path.join(directory, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(JSON.stringify({ captures: manifest.length, directory }));
} finally {
  await browser.close();
}
