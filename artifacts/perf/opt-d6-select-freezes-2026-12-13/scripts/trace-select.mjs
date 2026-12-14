// Chrome trace of the 1.5 s after selecting a room (3x CPU). Prints the main-thread tasks over 40 ms with their child events. node trace-select.mjs <url> <preMs> [cross]
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const url = process.argv[2]; const pre = Number(process.argv[3] ?? 0); const cross = process.argv[4] === 'cross';
const browser = await chromium.launch({ channel: 'chrome', headless: false, ignoreDefaultArgs: ['--enable-unsafe-swiftshader'], args: ['--use-angle=d3d11', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 3 });
if (process.env.TRACE_CSS) await page.addInitScript(css => { document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s); }); }, process.env.TRACE_CSS);
await page.goto(url, { waitUntil: 'load' });
await page.waitForSelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas', { timeout: 120000 });
await page.waitForTimeout(pre);
if (cross) { await page.selectOption('[data-testid="floor-select"]', '01'); await page.waitForFunction(() => document.querySelector('[data-testid="floor-select"]')?.value === '01' && document.querySelector('[data-testid="floor-map"]')?.getAttribute('data-drawing-ready') === 'true', null, { polling: 50 }); await page.waitForTimeout(1500); }
await page.getByRole('button', { name: 'Browse' }).first().click();
let target;
if (cross) target = page.locator('[data-room-id^="B03-01-"]').nth(5);
else if (process.env.TRACE_NOSEARCH) { target = page.locator('[data-room-id]').nth(2); } else { const search = page.locator('#room-search'); await search.click(); await search.pressSequentially('Audit', { delay: 60 }); target = page.locator('[data-room-id]').first(); }
await target.waitFor();
const cats = ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'v8.execute', 'blink', 'gpu', 'cc'];
if (process.env.TRACE_GO) {
  await target.click(); await page.getByRole('button', { name: 'Go here' }).waitFor(); await page.waitForTimeout(3000);
  await browser.startTracing(page, { categories: cats });
  await page.getByRole('button', { name: 'Go here' }).click();
  if (cross) { await page.locator('[data-testid="transition-choice-dialog"]').waitFor(); await page.waitForTimeout(2000); await page.locator('[data-testid="transition-choice-elevator"]').click(); }
  await page.locator('.route-result.ok').waitFor(); await page.waitForTimeout(1200);
} else {
  if (process.env.TRACE_SECOND) { await target.click(); await page.waitForTimeout(2500); target = page.locator('[data-room-id]').nth(Number(process.env.TRACE_SECOND)); }
  await browser.startTracing(page, { categories: cats });
  if (process.env.TRACE_NOSCROLL) await target.dispatchEvent('click'); else await target.click();
  await page.waitForTimeout(2000);
}
const buf = await browser.stopTracing();
writeFileSync(process.argv[5] ?? 'trace.json', buf);
await browser.close();
