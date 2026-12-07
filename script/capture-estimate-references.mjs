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
    if (url.protocol !== 'https:' || url.hostname !== 'skale.club' || url.username || url.password || !url.pathname.startsWith('/e/')) throw new Error('Review requires a public Skale Club estimate URL.');
    url.searchParams.set('preview', '1');
    for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
      const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
      const response = await page.request.get(new URL(`/api/estimates/slug/${url.pathname.split('/').pop()}`, url).href);
      if (!response.ok()) throw new Error('Public proposal could not be read.');
      const proposal = await response.json();
      if (!Array.isArray(proposal.services)) throw new Error('Review requires an unlocked public proposal.');
      const pt = url.searchParams.get('lang') === 'pt-BR';
      const structured = proposal.services.some(service => service.reference || service.comparison);
      const titles = [proposal.companyName || proposal.contactName || proposal.clientName,
        structured ? (pt ? 'Opções para o projeto' : 'Project options') : (pt ? 'Ajudamos empresas a crescerem de forma mais inteligente.' : 'We help businesses grow smarter.'),
        ...proposal.services.map(service => pt && service.titlePt ? service.titlePt : service.title),
        pt ? 'Vamos fazer seu negócio crescer.' : "Let's grow your business."];
      const screen = page.getByTestId('estimate-screen-slide');
      await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 45_000 });
      await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 20_000 });
      // Review every slide with the viewer's native navigation, including cover/intro.
      for (let index = 0; index < titles.length; index++) {
        await screen.getByRole('heading', { name: titles[index], exact: true }).waitFor();
        await page.waitForFunction(() => {
          const slide = document.querySelector('[data-testid="estimate-screen-slide"] > .estimate-slide');
          if (!slide) return false;
          const style = getComputedStyle(slide);
          return Number(style.opacity) >= 0.999 && Math.abs(new DOMMatrixReadOnly(style.transform).m42) < 0.5;
        }, undefined, { timeout: 10_000 });
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
        if (overflow) throw new Error('Proposal has horizontal overflow.');
        const visibleImage = screen.locator('a[data-testid="estimate-reference-card"] img').first();
        if (await visibleImage.count()) await visibleImage.evaluate(async image => {
          if (!image.complete) await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; });
          if (!image.naturalWidth) throw new Error('Reference thumbnail did not load.');
        });
        const screenshot = `proposal-${viewport.width}-${index}.png`;
        await page.screenshot({ path: path.join(directory, screenshot) });
        const links = screen.locator('a[data-testid="estimate-reference-card"]');
        const reference = await links.count() && await links.first().isVisible() ? links.first() : null;
        if (reference) {
          if (await reference.getAttribute('target') !== '_blank') throw new Error('Reference must open a separate tab.');
          const thumbnail = reference.locator('img');
          if (await thumbnail.count()) await thumbnail.evaluate(async image => {
            if (!image.complete) await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; });
            if (!image.naturalWidth) throw new Error('Reference thumbnail did not load.');
          });
          await reference.scrollIntoViewIfNeeded();
          await page.screenshot({ path: path.join(directory, screenshot.replace('.png', '-reference.png')) });
          const popupPromise = page.context().waitForEvent('page');
          await reference.click();
          const popup = await popupPromise;
          await popup.waitForLoadState('domcontentloaded', { timeout: 30_000 });
          const destination = popup.url();
          if (!['fullcolorpropainters.com', 'vitacellmedicalspa.com'].includes(new URL(destination).hostname)) throw new Error('Unexpected reference destination.');
          await popup.close();
          manifest.push({ viewport, index, screenshot, destination });
        } else manifest.push({ viewport, index, screenshot });
        const next = page.getByRole('button', { name: /next|próxim/i }).last();
        if (!(await next.count()) || await next.isDisabled()) break;
        await next.click();
      }
      await page.close();
    }
  } else {
    const references = [
      { name: 'essential-website', url: 'https://fullcolorpropainters.com/' },
      { name: 'custom-website', url: 'https://vitacellmedicalspa.com/' },
    ];
    for (const reference of references) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1 });
      const response = await page.goto(reference.url, { waitUntil: 'domcontentloaded', timeout: 45_000 });
      if (!response?.ok()) throw new Error(`Reference unavailable: ${reference.name}`);
      await page.waitForFunction(() => (document.body.innerText || '').trim().length > 100, undefined, { timeout: 25_000 });
      await page.evaluate(async () => { await document.fonts.ready; });
      await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});
      await page.waitForTimeout(1500);
      // Close the site's promotion through its own control before capturing the website.
      if (new URL(reference.url).hostname === 'vitacellmedicalspa.com') {
        const close = page.locator('button[aria-label="Close"].absolute.top-2.right-2').first();
        if (await close.isVisible()) {
          const button = await close.elementHandle();
          await close.click();
          await button?.waitForElementState('hidden');
        }
        if (await page.getByText('Claim Your 30% Off', { exact: true }).isVisible()) throw new Error('Promotion obscures the reference image.');
      }
      await page.evaluate(() => window.scrollTo(0, 0));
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
