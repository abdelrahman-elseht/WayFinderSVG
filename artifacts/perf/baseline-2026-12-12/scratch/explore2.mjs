import { chromium } from 'playwright';
const t = Date.now(); const log = m => console.log(((Date.now() - t) / 1000).toFixed(2) + 's ' + m);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await context.newPage();
page.on('pageerror', e => log('pageerror ' + e.message));
await page.goto('http://127.0.0.1:3900/', { waitUntil: 'load' });
await page.waitForFunction(() => !document.querySelector('.map-drawing-preview'), null, { timeout: 60000 }); log('ready');
await page.getByRole('button', { name: 'Browse' }).first().click();
await page.fill('#room-search', 'Audit');
await page.locator('[data-room-id]').first().click(); log('picked');
await page.getByRole('button', { name: 'Go here' }).click();
const t0 = Date.now();
await page.waitForSelector('.route-result.ok', { timeout: 30000 }).then(() => log('same-floor route ok after ' + (Date.now() - t0) + 'ms')).catch(e => log('no route'));
log('status: ' + (await page.$eval('[data-testid="route-status"]', e => e.textContent.slice(0, 160)).catch(() => 'none')));
log('playback: ' + (await page.$eval('[data-testid="playback-toggle"]', e => e.textContent + ' disabled=' + e.disabled).catch(() => 'none')));
// cross-floor
await page.getByRole('button', { name: 'Navigate' }).first().click();
const crossVal = await page.$$eval('#start-room option', os => os.find(o => /First Floor/.test(o.textContent))?.value);
log('cross start value: ' + crossVal);
if (crossVal) {
  const t1 = Date.now();
  await page.selectOption('#start-room', crossVal); log('start set to 01 room');
  await page.waitForSelector('[data-testid="transition-choice-dialog"], .route-result.ok', { timeout: 30000 }).catch(e => log('nothing'));
  log('dialog=' + (await page.$('[data-testid="transition-choice-dialog"]') ? 'yes' : 'no') + ' after ' + (Date.now() - t1) + 'ms');
  const opts = await page.$$eval('[data-testid^="transition-choice-"]', b => b.map(x => x.dataset.testid + ' :: ' + x.textContent.trim().slice(0, 80)));
  log('transition options: ' + JSON.stringify(opts));
  if (opts.length) {
    const t2 = Date.now();
    await page.locator('[data-testid^="transition-choice-"]').first().click(); log('chose first transition');
    await page.waitForSelector('.route-result.ok', { timeout: 30000 }).then(() => log('cross-floor route ok after ' + (Date.now() - t2) + 'ms')).catch(() => log('no cross route'));
    log('status2: ' + (await page.$eval('[data-testid="route-status"]', e => e.textContent.slice(0, 200)).catch(() => 'none')));
    log('floor-transition-status: ' + (await page.$eval('[data-testid="floor-transition-status"]', e => e.textContent.slice(0, 200)).catch(() => 'none')));
  }
}
await browser.close();
