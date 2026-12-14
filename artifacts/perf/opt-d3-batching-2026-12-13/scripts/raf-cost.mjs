// Where does a playback frame go? Wraps requestAnimationFrame callbacks (time per frame spent in rAF JS) and GL draw calls (count per frame)
// during same-floor playback at 3x CPU on the real GPU. node raf-cost.mjs <url> <label>
import { chromium } from 'playwright';
const [, , url, label] = process.argv;
const browser = await chromium.launch({ channel: 'chrome', headless: false, ignoreDefaultArgs: ['--enable-unsafe-swiftshader'], args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const page = await context.newPage();
await page.addInitScript(() => {
  const S = window.__s = { on: false, frames: 0, rafMs: 0, draws: 0, glMs: 0, cbs: 0 };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = cb => raf(t => { const t0 = performance.now(); cb(t); if (S.on) { S.rafMs += performance.now() - t0; S.cbs++; } });
  for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) for (const proto of [WebGL2RenderingContext.prototype]) { const f = proto[name]; proto[name] = function (...a) { if (S.on) S.draws++; return f.apply(this, a); }; }
  const loop = () => { if (S.on) S.frames++; raf(loop); }; raf(loop);
});
await page.goto(url, { waitUntil: 'load' });
await page.waitForSelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas');
await page.waitForTimeout(3000);
const cdp = await context.newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 3 });
await page.getByRole('button', { name: 'Browse' }).first().click();
const search = page.locator('#room-search'); await search.click(); await search.pressSequentially('Audit', { delay: 60 });
await page.locator('[data-room-id]').first().click();
await page.waitForTimeout(1500);
await page.getByRole('button', { name: 'Go here' }).click();
await page.locator('.route-result.ok').waitFor();
await page.waitForFunction(() => (document.querySelector('progress.playback-progress')?.value ?? 0) > 0.1);
await page.evaluate(() => { Object.assign(window.__s, { on: true, frames: 0, rafMs: 0, draws: 0, cbs: 0 }); });
await page.waitForTimeout(1200);
const r = await page.evaluate(() => { window.__s.on = false; return window.__s; });
console.log(JSON.stringify({ label, frames: r.frames, raf_ms_per_frame: +(r.rafMs / r.frames).toFixed(2), draws_per_frame: +(r.draws / r.frames).toFixed(1), raf_callbacks_per_frame: +(r.cbs / r.frames).toFixed(1) }));
await browser.close();
