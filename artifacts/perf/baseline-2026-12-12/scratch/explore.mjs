import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await context.newPage();
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)); });
const t0 = Date.now();
await page.goto('http://127.0.0.1:3900/', { waitUntil: 'load' });
console.log('load ms', Date.now() - t0);
await page.waitForSelector('[data-testid="floor-map"] canvas', { timeout: 60000 }).catch(e => console.log('no canvas', e.message));
await page.waitForFunction(() => !document.querySelector('.map-drawing-preview'), null, { timeout: 60000 }).catch(e => console.log('preview still there'));
console.log('ready ms', Date.now() - t0);
const info = await page.evaluate(() => ({
  floorOptions: [...document.querySelectorAll('[data-testid="floor-select"] option')].map(o => o.value + ':' + o.textContent),
  startOptions: [...document.querySelectorAll('#start-room option')].length,
  destOptions: [...document.querySelectorAll('#destination-room option')].length,
  roomButtons: document.querySelectorAll('[data-room-id]').length,
  sample: [...document.querySelectorAll('[data-room-id]')].slice(0, 5).map(b => b.dataset.roomId + ' | ' + b.textContent.slice(0, 80)),
  modeButtons: [...document.querySelectorAll('.mode-tabs button')].map(b => b.textContent),
  canvas: document.querySelector('[data-testid="floor-map"] canvas') ? 'yes' : 'no',
  text: document.querySelector('.map-topline')?.textContent,
  heapMB: performance.memory ? performance.memory.usedJSHeapSize / 1e6 : null,
}));
console.log(JSON.stringify(info, null, 1));
console.log('errors', errors.slice(0, 10));
await page.screenshot({ path: '/f/projects/WaySvgOpt/artifacts/perf/baseline-2026-12-12/scratch/explore-load.png' });
await browser.close();
