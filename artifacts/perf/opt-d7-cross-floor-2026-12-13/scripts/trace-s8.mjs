// One Chrome trace of the whole S8 flow (3x CPU, real GPU, no-scroll clicks): select a room on 01, dwell, Go here, dialog dwell, choice.
// node trace-s8.mjs <url> <out.json> [--cats gpu,cc] [--hide <css>] [--dialog-dwell ms]
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const argv = process.argv.slice(2); const url = argv[0]; const out = argv[1];
const opt = k => { const i = argv.indexOf('--' + k); return i >= 0 ? argv[i + 1] : null; };
const dwell = Number(opt('dialog-dwell') ?? 2000);
const launchOpts = { channel: 'chrome', headless: false, ignoreDefaultArgs: ['--enable-unsafe-swiftshader'], args: ['--use-angle=d3d11', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'], viewport: { width: 1920, height: 1080 } };
// --profile <dir>: persistent profile (keeps the GPU shader disk cache between runs, like the kiosk's own profile).
const browser = opt('profile') ? null : await chromium.launch(launchOpts);
const ctx = opt('profile') ? await chromium.launchPersistentContext(opt('profile'), launchOpts) : await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const closeAll = async () => { await ctx.close(); await browser?.close(); };
const page = ctx.pages()[0] ?? await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 3 });
if (opt('hide')) await page.addInitScript(css => { document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s); }); }, opt('hide'));
await page.goto(url, { waitUntil: 'load' });
await page.waitForSelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas', { timeout: 120000 });
await page.selectOption('[data-testid="floor-select"]', '01');
await page.waitForFunction(() => document.querySelector('[data-testid="floor-select"]')?.value === '01' && document.querySelector('[data-testid="floor-map"]')?.getAttribute('data-drawing-ready') === 'true', null, { polling: 50 });
await page.waitForTimeout(1500);
await page.getByRole('button', { name: 'Browse' }).first().click();
const clickVisible = async loc => { const b = await loc.evaluate(el => { let r = el.getBoundingClientRect(); let l = r.left, t = r.top, rr = r.right, bb = r.bottom; for (let p = el.parentElement; p; p = p.parentElement) { const cs = getComputedStyle(p); if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') { const q = p.getBoundingClientRect(); l = Math.max(l, q.left); t = Math.max(t, q.top); rr = Math.min(rr, q.right); bb = Math.min(bb, q.bottom); } } return { x: (Math.max(l, 0) + Math.min(rr, innerWidth)) / 2, y: (Math.max(t, 0) + Math.min(bb, innerHeight)) / 2 }; }); await page.mouse.click(b.x, b.y); };
const target = page.locator('[data-room-id^="B03-01-"]').nth(3); await target.waitFor();
const cats = (opt('cats') ?? 'devtools.timeline,disabled-by-default-devtools.timeline,v8.execute,blink.user_timing,blink,gpu,cc,viz,disabled-by-default-gpu.service,latencyInfo').split(',');
await (browser ?? ctx.browser()).startTracing(page, { categories: cats });
const mark = n => page.evaluate(n => performance.mark(n), n);
await mark('d7-select'); await clickVisible(target);
const go = page.getByRole('button', { name: 'Go here' }); await go.waitFor(); await page.waitForTimeout(2000);
await mark('d7-go'); await clickVisible(go);
await page.locator('[data-testid="transition-choice-dialog"]').waitFor(); await mark('d7-dialog'); await page.waitForTimeout(dwell);
await mark('d7-choice'); await clickVisible(page.locator('[data-testid="transition-choice-elevator"]'));
await page.locator('.route-result.ok').waitFor(); await mark('d7-route'); await page.waitForTimeout(1500);
writeFileSync(out, await (browser ?? ctx.browser()).stopTracing());
await closeAll();
