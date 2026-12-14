// Room card screenshots (1080p, dpr 1) for 3 rooms: smallest and largest thumbnail crop on GF, one room on 01. node card-shots.mjs <url> <label> <outDir>
import { chromium } from 'playwright';
const [url, label, out] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
await page.goto(url); await page.waitForSelector('[data-drawing-ready="true"] canvas'); await page.waitForTimeout(2500);
await page.getByRole('button', { name: 'Browse' }).first().click();
const ids = await page.locator('[data-room-id]').evaluateAll(els => els.map(e => e.getAttribute('data-room-id')));
const widths = [];
for (const id of ids.slice(0, 30)) { await page.locator(`[data-room-id="${id}"]`).click(); await page.waitForTimeout(150); const w = await page.evaluate(() => Number(document.querySelector('.room-preview svg')?.getAttribute('viewBox')?.split(' ')[2] ?? 0)); widths.push([id, w]); }
const sorted = widths.filter(x => x[1]).sort((a, b) => a[1] - b[1]);
const picks = { small: sorted[0][0], large: sorted[sorted.length - 1][0] };
console.log(label, 'widths', sorted[0], sorted[sorted.length - 1]);
const shot = async (name, id) => { await page.locator(`[data-room-id="${id}"]`).click(); await page.waitForTimeout(1200); await page.locator('.detail-card').screenshot({ path: `${out}/${name}-${label}.png` }); };
await shot('card-small', picks.small); await shot('card-large', picks.large);
await page.selectOption('[data-testid="floor-select"]', '01'); await page.waitForTimeout(2500);
const id01 = await page.locator('[data-room-id^="B03-01-"]').nth(5).getAttribute('data-room-id');
await shot('card-floor01', id01);
await browser.close();
