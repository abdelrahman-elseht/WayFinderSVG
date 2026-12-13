// Draw calls, texture memory, idle redraws and layout/build time per floor and language (dev hook window.__roofNames), 1920x1080.
import { chromium } from 'playwright';
import fs from 'node:fs';
const URL_ = process.argv[2] ?? 'http://127.0.0.1:3922/';
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage(); page.setDefaultTimeout(120000);
await page.goto(URL_, { waitUntil: 'load' });
await page.waitForFunction(() => window.__roofNames);
const out = { viewport: '1920x1080', perFloor: {}, idle: null };
for (const lang of ['en', 'ar']) {
  if (lang === 'ar') await page.locator('.language-button').click();
  for (const floor of ['GF', '01', '02']) {
    await page.selectOption('[data-testid="floor-select"]', floor);
    await page.waitForFunction(([f, l]) => window.__roofNames?.floorId === f && window.__roofNames?.language === l && window.__roofNames.tiers === 3, [floor, lang]);
    await new Promise(r => setTimeout(r, 800));
    out.perFloor[`${floor}|${lang}`] = await page.evaluate(() => { const n = window.__roofNames; const d = n.drawCalls(); return { ...d, atlas: n.stats, atlasMB: +(n.stats.atlasBytes / 1048576).toFixed(3) }; });
  }
}
// idle: no canvas renders over 2 s (frameloop demand)
await new Promise(r => setTimeout(r, 1500));
const before = await page.evaluate(() => window.__roofNames.renderFrames()); await new Promise(r => setTimeout(r, 2000));
const after = await page.evaluate(() => window.__roofNames.renderFrames());
out.idle = { seconds: 2, rendersDuringIdle: after - before };
fs.writeFileSync(new URL('../perf-browser.json', import.meta.url), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
await browser.close();
