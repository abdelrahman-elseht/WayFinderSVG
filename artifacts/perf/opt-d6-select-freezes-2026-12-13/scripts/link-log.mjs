// Logs every WebGL program link (with shader name/defines) and when: at load, at selection, after Go here. node link-log.mjs <url>
import { chromium } from 'playwright';
const url = process.argv[2];
const browser = await chromium.launch({ channel: 'chrome', headless: false, ignoreDefaultArgs: ['--enable-unsafe-swiftshader'], args: ['--use-angle=d3d11', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
await page.addInitScript(() => {
  window.__links = [];
  for (const C of [WebGL2RenderingContext, WebGLRenderingContext]) {
    const src = new WeakMap();
    const ss = C.prototype.shaderSource; C.prototype.shaderSource = function (s, t) { src.set(s, t); return ss.call(this, s, t); };
    const as = C.prototype.attachShader; C.prototype.attachShader = function (p, s) { const l = src.get(s) || ''; const kind = /instanceStart/.test(l)?'LINE':/roughness/.test(l)?'STD':/diffuse/.test(l)?'BASIC':/uniform sampler2D/.test(l)?'SAMPLER':'other'; const m=[0,kind]; const defs = (l.match(/#define (USE_\w+|[A-Z_]+_COUNT\w*|\w*LINES|ALPHA\w+|FLAT\w+)/g) || []).join(',').slice(0, 200); (p.__n ??= []).push(m[1]+' '+l.length+' '+defs); return as.call(this, p, s); };
    const lp = C.prototype.linkProgram; C.prototype.linkProgram = function (p) { const t0 = performance.now(); const r = lp.call(this, p); window.__links.push({ t: Math.round(performance.now()), ms: +(performance.now() - t0).toFixed(1), n: (p.__n ?? []).slice(0, 1).join('|') }); return r; };
  }
});
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 3 });
await page.goto(url, { waitUntil: 'load' });
await page.waitForSelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas', { timeout: 120000 });
await page.waitForTimeout(4000);
const mark = async (label) => { const l = await page.evaluate(() => { const r = window.__links.slice(); window.__links.length = 0; return r; }); console.log('##', label, l.length); for (const x of l) console.log('  ', x.ms, x.n); };
await mark('load+4s');
await page.getByRole('button', { name: 'Browse' }).first().click();
const search = page.locator('#room-search'); await search.click(); await search.pressSequentially('Audit', { delay: 60 });
await page.waitForTimeout(500); await mark('browse+search');
await page.locator('[data-room-id]').first().click(); await page.waitForTimeout(3000); await mark('select+3s');
await page.getByRole('button', { name: 'Go here' }).click(); await page.locator('.route-result.ok').waitFor(); await page.waitForTimeout(1500); await mark('go+1.5s');
await browser.close();
