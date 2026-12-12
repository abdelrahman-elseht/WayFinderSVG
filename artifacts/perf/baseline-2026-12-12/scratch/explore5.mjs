import { chromium } from 'playwright';
const t = Date.now(); const log = m => console.log(((Date.now() - t) / 1000).toFixed(2) + 's ' + m);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await context.newPage();
await page.goto('http://127.0.0.1:3900/', { waitUntil: 'load' });
await page.waitForFunction(() => !document.querySelector('.map-drawing-preview'), null, { timeout: 60000 });
await page.getByRole('button', { name: 'Browse' }).first().click();
await page.fill('#room-search', 'Audit');
await page.locator('[data-room-id]').first().click();
await new Promise(r => setTimeout(r, 500));
await page.mouse.move(200, 650); await page.mouse.wheel(0, 400); await new Promise(r => setTimeout(r, 400));
const bb = await page.$eval('.primary-button', el => { const r = el.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; });
log('button rect after wheel ' + JSON.stringify(bb));
if (bb[1] > 0 && bb[1] + bb[3] < 844) {
  await page.mouse.click(bb[0] + bb[2] / 2, bb[1] + bb[3] / 2);
  log('clicked Go here by coordinate');
  const t0 = Date.now();
  await page.waitForSelector('.route-result.ok', { timeout: 30000 }).then(() => log('route ok after ' + (Date.now() - t0) + 'ms')).catch(() => log('no route'));
  log('status: ' + (await page.$eval('[data-testid="route-status"]', e => e.textContent.slice(0, 160)).catch(() => 'none')));
}
await browser.close();
