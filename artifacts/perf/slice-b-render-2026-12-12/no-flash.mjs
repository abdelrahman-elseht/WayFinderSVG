// Hard reload at 6x CPU, recorded as video; page-side rAF sampler logs what is inside the map area each frame. Usage: node no-flash.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
const OUT = 'no-flash'; fs.mkdirSync(`${OUT}/video`, { recursive: true });
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: { dir: `${OUT}/video`, size: { width: 960, height: 540 } } });
const page = await context.newPage();
page.setDefaultTimeout(120000);
const reqs = [];
page.on('request', r => { if (/master\.(svg|raster)/.test(r.url())) reqs.push(r.url()); });
await page.addInitScript(() => {
  window.__samples = [];
  const tick = () => {
    const map = document.querySelector('[data-testid="floor-map"]');
    window.__samples.push({ t: Math.round(performance.now()), map: !!map, canvas: !!map?.querySelector('canvas'),
      flatImg: map ? map.querySelectorAll('img[src*="master"], svg, picture').length : 0, ready: map?.getAttribute('data-drawing-ready') });
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});
await page.goto('http://127.0.0.1:3913/', { waitUntil: 'load' });
await page.waitForFunction(() => document.querySelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas'));
await page.waitForTimeout(500);
const cdp = await context.newCDPSession(page);
await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
reqs.length = 0;
await page.evaluate(() => { window.__samples.length = 0; });
const mapBox = await page.locator('[data-testid="floor-map"]').boundingBox();
// hard reload (fresh sample log through a second navigation with the same init script)
const t0 = Date.now();
await page.reload({ waitUntil: 'load' });
await page.waitForFunction(() => document.querySelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas'));
await page.waitForTimeout(1500);
const samples = await page.evaluate(() => window.__samples);
const firstCanvas = samples.find(s => s.canvas);
const before = samples.filter(s => !s.canvas);
const result = {
  reload_to_ready_ms: Date.now() - t0, cpu_throttle: 6, viewport: '1920x1080', map_box: mapBox,
  map_asset_requests_on_reload: reqs, raster_requests: reqs.filter(u => /raster/.test(u)).length, svg_requests: reqs.filter(u => /master\.svg/.test(u)).length,
  page_samples: samples.length, samples_before_canvas: before.length, first_canvas_t: firstCanvas?.t,
  max_flat_elements_in_map_before_canvas: Math.max(0, ...before.map(s => s.flatImg)),
  max_flat_elements_in_map_ever: Math.max(0, ...samples.map(s => s.flatImg)),
};
fs.writeFileSync(`${OUT}/check-page.json`, JSON.stringify(result, null, 2));
const video = page.video();
await context.close();
fs.copyFileSync(await video.path(), `${OUT}/reload-6x.webm`);
console.log(JSON.stringify(result, null, 1));
await browser.close();
