// Timeline of route worker progress vs selection at 3x CPU. node timeline.mjs <url> [dwellAfterReadyMs]
import { chromium } from 'playwright';
const url = process.argv[2]; const pre = Number(process.argv[3] ?? 0);
const browser = await chromium.launch({ channel: 'chrome', headless: false, ignoreDefaultArgs: ['--enable-unsafe-swiftshader'], args: ['--use-angle=d3d11', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 3 });
await page.addInitScript(() => {
  window.__tl = []; const t0 = performance.now();
  setInterval(() => { const s = window.__routeWorkerStats; if (s) window.__tl.push([Math.round(performance.now()), s.graphsLoaded, s.jobsDone, s.jobsFailed, s.mismatches]); }, 50);
  window.__lt = []; new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: 'longtask', buffered: true });
});
await page.goto(url, { waitUntil: 'load' });
await page.waitForSelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas', { timeout: 120000 });
const tReady = await page.evaluate(() => Math.round(performance.now()));
await page.waitForTimeout(pre);
await page.getByRole('button', { name: 'Browse' }).first().click();
const search = page.locator('#room-search'); await search.click(); await search.pressSequentially('Audit', { delay: 60 });
const target = page.locator('[data-room-id]').first(); await target.waitFor();
const tSel = await page.evaluate(() => Math.round(performance.now()));
const PROF = process.env.PROFILE_SELECT; const PROF_GO = process.env.PROFILE_GO;
if (PROF) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: Number(process.env.PROF_US ?? 500) }); await cdp.send('Profiler.start'); }
await target.click();
await page.getByRole('button', { name: 'Go here' }).waitFor();
await page.waitForTimeout(Number(process.argv[4] ?? 3000));
if (PROF) { const { profile } = await cdp.send('Profiler.stop'); (await import('node:fs')).writeFileSync(PROF, JSON.stringify(profile)); }
if (PROF_GO) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: Number(process.env.PROF_US ?? 500) }); await cdp.send('Profiler.start'); }
const tGo = await page.evaluate(() => Math.round(performance.now()));
await page.getByRole('button', { name: 'Go here' }).click();
await page.locator('.route-result.ok').waitFor();
if (PROF_GO) { const { profile } = await cdp.send('Profiler.stop'); (await import('node:fs')).writeFileSync(PROF_GO, JSON.stringify(profile)); }
const tRoute = await page.evaluate(() => Math.round(performance.now()));
const tl = await page.evaluate(() => window.__tl); const lt = await page.evaluate(() => window.__lt);
let last = ''; const rows = [];
for (const r of tl) { const k = r.slice(1).join(','); if (k !== last) { rows.push(`t=${r[0]} graphs=${r[1]} done=${r[2]} failed=${r[3]} mism=${r[4]}`); last = k; } }
console.log({ tReady, tSel, tGo, tRoute, routeMs: tRoute - tGo });
console.log(rows.join('\n'));
console.log('longtasks after ready', JSON.stringify(lt.filter(x => x[0] >= tReady)));
await browser.close();
