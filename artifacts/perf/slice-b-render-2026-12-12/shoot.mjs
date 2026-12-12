// Idle + selected-block screenshots (en and ar), plus 2x zoomed crops. Usage: node shoot.mjs --dir roof-border --tag after [--lang ar]
import { chromium } from 'playwright';
import fs from 'node:fs';
const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[i + 1]]] : a), []));
const dir = args.dir; const tag = args.tag; fs.mkdirSync(dir, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
for (const lang of ['en', 'ar']) {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto('http://127.0.0.1:3913/?floor=GF', { waitUntil: 'load' });
  await page.waitForFunction(() => document.querySelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas'));
  if (lang === 'ar') await page.locator('.language-button').click();
  await sleep(1500);
  await page.screenshot({ path: `${dir}/${tag}-idle-${lang}.png` });
  const labels = page.locator('.map-label');
  const pick = labels.nth(8); const b = await pick.boundingBox();
  await pick.click(); await sleep(1500);
  await page.screenshot({ path: `${dir}/${tag}-selected-${lang}.png` });
  const clip = { x: Math.max(0, b.x - 160), y: Math.max(0, b.y - 140), width: 420, height: 300 };
  await page.screenshot({ path: `${dir}/${tag}-selected-crop-${lang}.png`, clip });
  await context.close();
}
await browser.close();
