// S1 tap-to-route (no speculation window): long tasks around the Go here tap, and the worker timeline. node s1-tap.mjs <url>
import { chromium } from 'playwright';
const url = process.argv[2];
const browser = await chromium.launch({ channel: 'chrome', headless: false, ignoreDefaultArgs: ['--enable-unsafe-swiftshader'], args: ['--use-angle=d3d11', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
await cdp.send('Network.setCacheDisabled', { cacheDisabled: true }); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 3 });
await page.addInitScript(() => { window.__lt = []; new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: 'longtask', buffered: true }); });
await page.goto(url, { waitUntil: 'load' });
await page.waitForFunction(() => document.querySelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas'));
const tReady = await page.evaluate(() => Math.round(performance.now()));
await page.getByRole('button', { name: 'Browse' }).first().click(); const tBrowse = await page.evaluate(() => Math.round(performance.now()));
const search = page.locator('#room-search'); await search.click(); await search.pressSequentially('Audit', { delay: 60 });
const first = page.locator('[data-room-id]').first(); await first.waitFor(); const tSel = await page.evaluate(() => Math.round(performance.now()));
await first.click(); const go = page.getByRole('button', { name: 'Go here' }); await go.waitFor();
const tTap = await page.evaluate(() => Math.round(performance.now())); if (process.env.PROFILE_GO) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 }); await cdp.send('Profiler.start'); }
await go.click();
await page.locator('.route-result.ok').waitFor(); if (process.env.PROFILE_GO) { const { profile } = await cdp.send('Profiler.stop'); (await import('node:fs')).writeFileSync(process.env.PROFILE_GO, JSON.stringify(profile)); }
const tRoute = await page.evaluate(() => Math.round(performance.now()));
const lt = await page.evaluate(() => window.__lt);
console.log({ tReady, browse: tBrowse - tReady, sel: tSel - tReady, tap: tTap - tReady, routeMs: tRoute - tTap });
console.log('longtasks rel ready', JSON.stringify(lt.filter(x => x[0] >= tReady - 100).map(x => [x[0] - tReady, x[1]])));
await browser.close();
