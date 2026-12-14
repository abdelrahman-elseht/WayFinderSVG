// Three states at 1080p for one build: idle, room selected (GF), route after Go here (+3 s). node shots.mjs <url> <label> <outDir>
import { chromium } from 'playwright';
const [url, label, out] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 }, reducedMotion: 'reduce' })).newPage();
await page.goto(url); await page.waitForSelector('[data-drawing-ready="true"] canvas'); await page.waitForTimeout(4000);
await page.screenshot({ path: `${out}/idle-${label}.png` });
await page.getByRole('button', { name: 'Browse' }).first().click();
const s = page.locator('#room-search'); await s.click(); await s.pressSequentially('Audit', { delay: 40 });
await page.locator('[data-room-id]').first().click(); await page.waitForTimeout(2500);
await page.mouse.move(5, 5);
await page.screenshot({ path: `${out}/selected-${label}.png` });
await page.getByRole('button', { name: 'Go here' }).click(); await page.locator('.route-result.ok').waitFor(); await page.waitForTimeout(3500);
await page.screenshot({ path: `${out}/route-${label}.png` });
await browser.close();
