// Route style shots: GF same-floor, 01 and 02 cross-floor routes at 1080p, GF at 2560x1440 (4K scale 1.75; no 4K screen). node route-shots.mjs <url> <label> <outDir>
import { chromium } from 'playwright';
const [url, label, out] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: false, ignoreDefaultArgs: ['--enable-unsafe-swiftshader'], args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
async function run(name, vw, vh, floorLabel) {
  const page = await (await browser.newContext({ viewport: { width: vw, height: vh }, reducedMotion: 'reduce' })).newPage();
  await page.goto(url); await page.waitForSelector('[data-drawing-ready="true"] canvas'); await page.waitForTimeout(3000);
  if (floorLabel) {
    await page.getByRole('button', { name: 'Navigate' }).first().click();
    const v = await page.$$eval('#destination-room option', (os, l) => os.find(o => new RegExp(l).test(o.textContent))?.value, floorLabel);
    await page.selectOption('#destination-room', v);
    await page.locator('[data-testid="transition-choice-dialog"]').waitFor();
    const ids = await page.$$eval('[data-testid^="transition-choice-"]', bs => bs.map(b => b.dataset.testid).filter(i => i !== 'transition-choice-dialog'));
    await page.locator(`[data-testid="${ids.includes('transition-choice-elevator') ? 'transition-choice-elevator' : ids[0]}"]`).click();
    await page.locator('.route-result.ok').waitFor(); await page.waitForTimeout(4000);
    // last part of the route is on the destination floor; make sure that floor is shown
    const fl = await page.locator('[data-testid="floor-select"]').inputValue(); console.log(name, 'floor shown', fl);
  } else {
    await page.getByRole('button', { name: 'Browse' }).first().click();
    const s = page.locator('#room-search'); await s.click(); await s.pressSequentially('Audit', { delay: 40 });
    await page.locator('[data-room-id]').first().click(); await page.waitForTimeout(800);
    await page.getByRole('button', { name: 'Go here' }).click(); await page.locator('.route-result.ok').waitFor(); await page.waitForTimeout(3500);
  }
  await page.mouse.move(3, 3); await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/${name}-${label}.png` });
  await page.context().close();
}
await run('gf-1080', 1920, 1080, null);
await run('f01-1080', 1920, 1080, 'First Floor');
await run('f02-1080', 1920, 1080, 'Second Floor');
await run('gf-1440-4kscale', 2560, 1440, null);
await browser.close();
