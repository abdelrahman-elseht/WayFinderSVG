import { chromium } from 'playwright';
const t = Date.now(); const log = m => console.log(((Date.now() - t) / 1000).toFixed(2) + 's ' + m);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const page = await context.newPage();
page.on('pageerror', e => log('pageerror ' + e.message));
await page.goto('http://127.0.0.1:3900/', { waitUntil: 'load' });
await page.waitForFunction(() => !document.querySelector('.map-drawing-preview'), null, { timeout: 60000 }); log('ready');
await page.getByRole('button', { name: 'Browse' }).first().click();
await page.fill('#room-search', 'Audit');
await page.locator('[data-room-id]').first().click();
if (!(await page.$('.map-workspace.details-collapsed'))) await page.locator('.details-toggle').click();
await new Promise(r => setTimeout(r, 300));
const bb = await page.$eval('.primary-button', el => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
await page.mouse.click(bb[0], bb[1]); log('clicked go here at ' + bb.map(Math.round));
const okT = await page.waitForSelector('.route-result.ok', { timeout: 30000 }).then(() => 'ok').catch(() => 'NO'); log('route ' + okT + ' status=' + (await page.$eval('[data-testid="route-status"]', e => e.textContent.replace(/\s+/g,' ').slice(0,160)).catch(() => 'none')));
const samples = [];
for (let i = 0; i < 80; i++) {
  const s = await page.evaluate(() => ({ p: document.querySelector('progress.playback-progress')?.value, f: document.querySelector('[data-testid="floor-select"]')?.value, tr: document.querySelector('[data-testid="floor-transition-status"]')?.textContent?.slice(0, 60) ?? null, toggle: document.querySelector('[data-testid="playback-toggle"]')?.textContent }));
  samples.push(s); if (i % 5 === 0) log(JSON.stringify(s));
  if (s.p >= 1) break;
  await new Promise(r => setTimeout(r, 500));
}
log('same-floor done samples=' + samples.length + ' last=' + JSON.stringify(samples.at(-1)));
// cross floor
await page.getByRole('button', { name: 'Navigate' }).first().click();
const crossVal = await page.$$eval('#start-room option', os => os.find(o => /First Floor/.test(o.textContent))?.value);
await page.selectOption('#start-room', crossVal); log('start=' + crossVal);
await page.waitForSelector('[data-testid="transition-choice-dialog"]', { timeout: 30000 }).catch(() => log('no dialog'));
const opts = await page.$$eval('[data-testid^="transition-choice-"]', b => b.map(x => x.dataset.testid + ' :: ' + x.textContent.replace(/\s+/g,' ').trim().slice(0, 120)));
log('options ' + JSON.stringify(opts));
await page.locator('[data-testid^="transition-choice-"]').first().click(); log('chose');
const cs = [];
await page.waitForSelector('.route-result.ok', { timeout: 30000 }).catch(() => log('no cross route'));
log('cross status: ' + (await page.$eval('[data-testid="route-status"]', e => e.textContent.replace(/\s+/g,' ').slice(0, 200)).catch(() => 'none')));
for (let i = 0; i < 200; i++) {
  const s = await page.evaluate(() => ({ p: document.querySelector('progress.playback-progress')?.value, f: document.querySelector('[data-testid="floor-select"]')?.value, tr: document.querySelector('[data-testid="floor-transition-status"]')?.textContent?.replace(/\s+/g,' ').slice(0, 80) ?? null, toggle: document.querySelector('[data-testid="playback-toggle"]')?.textContent }));
  cs.push({ at: Date.now() - t, ...s });
  if (s.p >= 1) break;
  await new Promise(r => setTimeout(r, 400));
}
let prev = null; for (const s of cs) { if (!prev || s.f !== prev.f || (s.tr ?? '') !== (prev.tr ?? '')) log('CHANGE ' + JSON.stringify(s)); prev = s; }
log('cross samples=' + cs.length + ' last=' + JSON.stringify(cs.at(-1)));
await browser.close();
