// usage: node shot.mjs <tag> <dpr>   (dev server on 127.0.0.1:3921)
import { chromium } from '@playwright/test';
const [tag, dpr = '1'] = process.argv.slice(2);
const out = 'artifacts/perf/door-notches-2026-12-13/screenshots';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const floor of ['GF', '01', '02']) {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: Number(dpr), reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:3921/?floor=${floor}`, { waitUntil: 'load', timeout: 240000 });
  await page.waitForSelector('canvas', { timeout: 240000 });
  await page.waitForTimeout(12000);
  await page.screenshot({ path: `${out}/${floor}-${tag}-dpr${dpr}.png` });
  console.log('shot', floor);
  await ctx.close();
}
await browser.close();
