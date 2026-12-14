// CPU profile per phase of the S8 flow (3x CPU, persistent warm profile). node prof-s8.mjs <url> <outPrefix> [--profile dir]
// Phases: select (click to +1500 ms), go (Go here click to dialog + 400 ms), choice (choice click to route visible + 600 ms).
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const argv = process.argv.slice(2); const url = argv[0]; const out = argv[1];
const opt = k => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : null; };
const launchOpts = { channel: 'chrome', headless: false, ignoreDefaultArgs: ['--enable-unsafe-swiftshader'], args: ['--use-angle=d3d11', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'], viewport: { width: 1920, height: 1080 } };
const browser = opt('profile') ? null : await chromium.launch(launchOpts);
const ctx = opt('profile') ? await chromium.launchPersistentContext(opt('profile'), launchOpts) : await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const page = ctx.pages()[0] ?? await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 3 });
await page.goto(url, { waitUntil: 'load' });
await page.waitForSelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas', { timeout: 180000 });
await page.selectOption('[data-testid="floor-select"]', '01');
await page.waitForFunction(() => document.querySelector('[data-testid="floor-select"]')?.value === '01' && document.querySelector('[data-testid="floor-map"]')?.getAttribute('data-drawing-ready') === 'true', null, { polling: 50 });
await page.waitForTimeout(2500);
await page.getByRole('button', { name: 'Browse' }).first().click();
const clickVisible = async loc => { const b = await loc.evaluate(el => { let r = el.getBoundingClientRect(); let l = r.left, t = r.top, rr = r.right, bb = r.bottom; for (let p = el.parentElement; p; p = p.parentElement) { const cs = getComputedStyle(p); if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') { const q = p.getBoundingClientRect(); l = Math.max(l, q.left); t = Math.max(t, q.top); rr = Math.min(rr, q.right); bb = Math.min(bb, q.bottom); } } return { x: (Math.max(l, 0) + Math.min(rr, innerWidth)) / 2, y: (Math.max(t, 0) + Math.min(bb, innerHeight)) / 2 }; }); await page.mouse.click(b.x, b.y); };
const target = page.locator('[data-room-id^="B03-01-"]').nth(3); await target.waitFor();
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 });
const phase = async (name, fn) => { await cdp.send('Profiler.start'); await fn(); const { profile } = await cdp.send('Profiler.stop'); writeFileSync(`${out}-${name}.cpuprofile`, JSON.stringify(profile)); };
await phase('select', async () => { await clickVisible(target); await page.getByRole('button', { name: 'Go here' }).waitFor(); await page.waitForTimeout(1500); });
const go = page.getByRole('button', { name: 'Go here' });
await phase('go', async () => { await clickVisible(go); await page.locator('[data-testid="transition-choice-dialog"]').waitFor(); await page.waitForTimeout(400); });
await page.waitForTimeout(2000);
await phase('choice', async () => { await clickVisible(page.locator('[data-testid="transition-choice-elevator"]')); await page.locator('.route-result.ok').waitFor(); await page.waitForTimeout(600); });
await ctx.close(); await browser?.close();
