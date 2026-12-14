// Four states at 1080p, reduced motion: idle, room selected, cross-floor dialog open, route after the lift choice (+3 s). Also counts console errors.
// node shots-d7.mjs <url> <label> <outDir>
import { chromium } from 'playwright';
const [url, label, out] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 }, reducedMotion: 'reduce' })).newPage();
const errors = []; page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); }); page.on('pageerror', e => errors.push('pageerror ' + String(e).slice(0, 200)));
await page.goto(url); await page.waitForSelector('[data-drawing-ready="true"] canvas'); await page.waitForTimeout(4000);
await page.screenshot({ path: `${out}/idle-${label}.png` });
await page.getByRole('button', { name: 'Browse' }).first().click();
const s = page.locator('#room-search'); await s.click(); await s.pressSequentially('Audit', { delay: 40 });
await page.locator('[data-room-id]').first().click(); await page.waitForTimeout(2500); await page.mouse.move(5, 5);
await page.screenshot({ path: `${out}/selected-${label}.png` });
await page.reload(); await page.waitForSelector('[data-drawing-ready="true"] canvas'); await page.waitForTimeout(3000);
await page.getByRole('button', { name: 'Navigate' }).first().click();
const val = await page.$$eval('#destination-room option', os => os.find(o => /Lecture|Hall|Lab/i.test(o.textContent) && o.value)?.value);
const vals = await page.$$eval('#destination-room option', os => os.map(o => [o.value, o.textContent]));
const cross = process.env.CROSS_LABEL ? vals.find(v => new RegExp(process.env.CROSS_LABEL).test(v[1]))?.[0] : null;
await page.selectOption('#destination-room', cross ?? val);
const dialog = page.locator('[data-testid="transition-choice-dialog"]'); const hasDialog = await dialog.waitFor({ timeout: 6000 }).then(() => true, () => false);
await page.waitForTimeout(2500); await page.mouse.move(5, 5);
await page.screenshot({ path: `${out}/dialog-${label}.png` });
if (hasDialog) { const id = await page.$$eval('[data-testid^="transition-choice-"]', bs => bs.map(b => b.dataset.testid).filter(x => x !== 'transition-choice-dialog')); await page.locator(`[data-testid="${id.includes('transition-choice-elevator') ? 'transition-choice-elevator' : id[0]}"]`).click(); }
await page.locator('.route-result.ok').waitFor(); await page.waitForTimeout(3500);
await page.screenshot({ path: `${out}/route-${label}.png` });
console.log(label, JSON.stringify({ hasDialog, errors }));
await browser.close();
