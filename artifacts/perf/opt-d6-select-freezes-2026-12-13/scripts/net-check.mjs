// Lists requests made after Browse opens through select + Go here. node net-check.mjs <url>
import { chromium } from 'playwright';
const browser = await chromium.launch({ channel: 'chrome', headless: false, args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
const errs = []; page.on('console', m => m.type() === 'error' && errs.push(m.text())); page.on('pageerror', e => errs.push(String(e)));
await page.goto(process.argv[2]); await page.waitForSelector('[data-drawing-ready="true"] canvas'); await page.waitForTimeout(3000);
const reqs = []; page.on('request', r => reqs.push(r.url().replace(/^https?:\/\/[^/]+/, '')));
await page.getByRole('button', { name: 'Browse' }).first().click();
const s = page.locator('#room-search'); await s.click(); await s.pressSequentially('Audit', { delay: 60 });
await page.locator('[data-room-id]').first().click(); await page.waitForTimeout(2500);
await page.getByRole('button', { name: 'Go here' }).click(); await page.locator('.route-result.ok').waitFor(); await page.waitForTimeout(1500);
console.log('requests:', reqs.length); reqs.forEach(r => console.log(' ', r.slice(0, 110))); console.log('master.svg requests:', reqs.filter(r => /master\.svg/.test(r)).length); console.log('console errors:', errs);
await browser.close();
