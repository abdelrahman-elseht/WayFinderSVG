// Low reach S8 quick check at 3x CPU: select a first-floor room in the rooms pane, Go here, pick the lift. node lr-s8.mjs <url> <runs>
import { chromium } from 'playwright';
const [url, runs = '3'] = process.argv.slice(2);
const out = [];
for (let i = 0; i < +runs; i++) {
  const browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
  const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  await page.addInitScript(() => { window.__lt = []; try { new PerformanceObserver(l => l.getEntries().forEach(e => window.__lt.push([e.startTime, e.duration]))).observe({ type: 'longtask', buffered: true }); } catch {} });
  const cdp = await page.context().newCDPSession(page);
  await page.goto(url); await page.waitForSelector('[data-drawing-ready="true"] canvas'); await page.waitForTimeout(4000);
  await page.locator('[data-testid="low-reach-toggle"]').click(); await page.waitForTimeout(2500);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 3 });
  await page.locator('[data-testid="lr-tab-map"]').click(); await page.locator('[data-testid="lr-floor-01"]').click(); await page.waitForTimeout(2500);
  await page.locator('[data-testid="lr-tab-rooms"]').click(); await page.waitForTimeout(1200);
  const room = page.locator('[data-room-id].lr-room').first();
  const hasRoom = await room.count();
  const t0 = await page.evaluate(() => performance.now());
  await room.click();
  await page.locator('.lr-dock .rp-go').waitFor(); await page.waitForTimeout(1500);
  const tGo = await page.evaluate(() => performance.now());
  await page.locator('.lr-dock .rp-go').click();
  await page.locator('[data-testid="transition-choice-dialog"]').waitFor(); const tDialog = await page.evaluate(() => performance.now());
  await page.waitForTimeout(2500);
  const ids = await page.$$eval('[data-testid^="transition-choice-"]', bs => bs.map(b => b.dataset.testid).filter(x => x !== 'transition-choice-dialog'));
  const tChoice = await page.evaluate(() => performance.now());
  await page.locator(`[data-testid="${ids.includes('transition-choice-elevator') ? 'transition-choice-elevator' : ids[0]}"]`).click();
  await page.locator('[data-testid="transition-choice-dialog"]').waitFor({ state: 'detached' }); const tClosed = await page.evaluate(() => performance.now());
  await page.waitForTimeout(1500);
  const lt = await page.evaluate(() => window.__lt);
  const max = (a, b) => Math.max(0, ...lt.filter(([s]) => s >= a && s < b).map(([, d]) => Math.round(d)));
  out.push({ hasRoom, select_long: max(t0, t0 + 1500), go_to_dialog_ms: Math.round(tDialog - tGo), dialog_long: max(tDialog, tChoice), choice_to_dialog_closed_ms: Math.round(tClosed - tChoice), choice_long_1500: max(tChoice, tChoice + 1500) });
  await browser.close();
}
console.log(JSON.stringify(out));
