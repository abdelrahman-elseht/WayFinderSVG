// Long animation frames (with script attribution) after selecting a room, at 3x CPU, no profiler. node loaf.mjs <url> <preMs> [cross]
import { chromium } from 'playwright';
const url = process.argv[2]; const pre = Number(process.argv[3] ?? 0); const cross = process.argv[4] === 'cross';
const browser = await chromium.launch({ channel: 'chrome', headless: false, ignoreDefaultArgs: ['--enable-unsafe-swiftshader'], args: ['--use-angle=d3d11', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 3 });
await page.addInitScript(() => {
  window.__loaf = []; window.__lt = [];
  new PerformanceObserver(l => l.getEntries().forEach(e => window.__loaf.push({ start: Math.round(e.startTime), dur: Math.round(e.duration), block: Math.round(e.blockingDuration), render: Math.round(e.renderStart ? e.startTime + e.duration - e.renderStart : 0), scripts: e.scripts.map(s => `${s.invokerType}:${s.sourceFunctionName || s.invoker}:${Math.round(s.duration)}@${s.sourceURL.split('/').pop()}`) }))).observe({ type: 'long-animation-frame', buffered: true });
  new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: 'longtask', buffered: true });
});
await page.goto(url, { waitUntil: 'load' });
await page.waitForSelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas', { timeout: 120000 });
await page.waitForTimeout(pre);
if (cross) { await page.selectOption('[data-testid="floor-select"]', '01'); await page.waitForFunction(() => document.querySelector('[data-testid="floor-select"]')?.value === '01' && document.querySelector('[data-testid="floor-map"]')?.getAttribute('data-drawing-ready') === 'true', null, { polling: 50 }); await page.waitForTimeout(1500); }
await page.getByRole('button', { name: 'Browse' }).first().click();
let target;
if (cross) target = page.locator('[data-room-id^="B03-01-"]').nth(5);
else { const search = page.locator('#room-search'); await search.click(); await search.pressSequentially('Audit', { delay: 60 }); target = page.locator('[data-room-id]').first(); }
await target.waitFor();
const tSel = await page.evaluate(() => Math.round(performance.now()));
await target.click();
await page.waitForTimeout(2500);
const loaf = await page.evaluate(() => window.__loaf); const lt = await page.evaluate(() => window.__lt);
console.log('tSel', tSel);
console.log('longtasks rel', JSON.stringify(lt.filter(x => x[0] >= tSel - 20).map(x => [x[0] - tSel, x[1]])));
for (const e of loaf.filter(e => e.start + e.dur >= tSel - 20)) console.log(`+${e.start - tSel} dur=${e.dur} block=${e.block} renderTail=${e.render}`, e.scripts.join(' | '));
await browser.close();
