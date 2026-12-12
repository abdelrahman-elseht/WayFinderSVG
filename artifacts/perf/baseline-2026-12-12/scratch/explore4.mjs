import { chromium } from 'playwright';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await context.newPage();
await page.goto('http://127.0.0.1:3900/', { waitUntil: 'load' });
await page.waitForFunction(() => !document.querySelector('.map-drawing-preview'), null, { timeout: 60000 });
await page.getByRole('button', { name: 'Browse' }).first().click();
await page.fill('#room-search', 'Audit');
await page.locator('[data-room-id]').first().click();
await new Promise(r => setTimeout(r, 500));
const info = await page.$eval('.primary-button', el => {
  const r = el.getBoundingClientRect(); const chain = []; let p = el;
  while (p && chain.length < 6) { const s = getComputedStyle(p); chain.push(p.className + ' pos=' + s.position + ' tf=' + s.transform + ' top=' + Math.round(p.getBoundingClientRect().top) + ' h=' + Math.round(p.getBoundingClientRect().height) + ' ov=' + s.overflow); p = p.parentElement; }
  return { rect: [r.x, r.y, r.width, r.height], vh: innerHeight, chain };
});
console.log(JSON.stringify(info, null, 1));
await page.screenshot({ path: 'F:/projects/WaySvgOpt/artifacts/perf/baseline-2026-12-12/scratch/explore-selected.png' });
await browser.close();
