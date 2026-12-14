// Experiment: does painting an invisible same-scale copy of the thumbnail ahead of time move the first-selection GPU raster spike? node prewarm-exp.mjs <url> <opacity|none>
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const [url, mode] = [process.argv[2], process.argv[3] ?? 'none'];
const browser = await chromium.launch({ channel: 'chrome', headless: false, ignoreDefaultArgs: ['--enable-unsafe-swiftshader'], args: ['--use-angle=d3d11', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 3 });
await page.goto(url, { waitUntil: 'load' });
await page.waitForSelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas', { timeout: 120000 });
await page.waitForTimeout(3000);
await page.getByRole('button', { name: 'Browse' }).first().click(); await page.waitForTimeout(1500);
const cats = ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'v8.execute', 'blink', 'gpu', 'cc'];
if (mode !== 'none') {
  await browser.startTracing(page, { categories: cats });
  await page.evaluate(op => {
    const href = performance.getEntriesByType('resource').map(e => e.name).find(n => /master\.svg/.test(n)) ?? '/maps/B03/GF/master.svg';
    const d = document.createElement('div'); d.id='warm-x0'; d.style.cssText=`position:fixed;left:0;top:0;width:278px;opacity:${op};pointer-events:none;z-index:1`; d.innerHTML = `<div class="room-preview" style="margin:0"><svg viewBox="1090 1225 220 100"><image href="${href}" x="650" y="500" width="3100" height="1550"/><polygon points="1100,1240 1200,1240 1200,1300 1100,1300" fill="#9bd" fill-opacity=".48" stroke="#146" stroke-width="2" stroke-dasharray="5 3"/></svg><span>Drawing detail</span></div>`; document.body.appendChild(d);
  }, mode);
  await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelectorAll('[id^=warm-x]').forEach(e=>e.remove()));
  writeFileSync('../traces/warm-inject.json', await browser.stopTracing());
}
await browser.startTracing(page, { categories: cats });
await page.locator('[data-room-id]').nth(2).click(); await page.waitForTimeout(2000);
writeFileSync('../traces/warm-select.json', await browser.stopTracing());
await browser.close();
