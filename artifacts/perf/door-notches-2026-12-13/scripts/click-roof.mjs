import { chromium } from '@playwright/test';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 }, reducedMotion: 'reduce' })).newPage();
await page.goto('http://127.0.0.1:3921/?floor=GF', { waitUntil: 'load', timeout: 240000 });
await page.waitForSelector('canvas'); await page.waitForTimeout(12000);
// Roof of Lounge G-29, directly beside its door notch.
await page.mouse.click(860, 612); await page.waitForTimeout(2500);
const text = await page.locator('body').innerText();
console.log(/Lounge/.test(text.split('Select a room')[0] ?? '') , text.match(/Lounge[^\n]*/g)?.slice(0, 4), /unconfirmed|not confirmed|unverified/i.test(text));
await page.screenshot({ path: 'artifacts/perf/door-notches-2026-12-13/screenshots/GF-roof-click-G-29.png' });
await browser.close();
