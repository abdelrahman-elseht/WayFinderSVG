// node shot-hi.mjs <floor> <dpr>: hi-dpr after-state screenshot used for crops
import { chromium } from '@playwright/test';
const [floor, dpr] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: Number(dpr), reducedMotion: 'reduce' });
const page = await ctx.newPage();
await page.goto(`http://127.0.0.1:3921/?floor=${floor}`, { waitUntil: 'load', timeout: 240000 });
await page.waitForSelector('canvas', { timeout: 240000 });
await page.waitForTimeout(15000);
await page.screenshot({ path: `artifacts/perf/door-notches-2026-12-13/screenshots/${floor}-after-dpr${dpr}.png` });
await browser.close();
