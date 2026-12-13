// node selected-crop.mjs : dpr3 crop of the Meeting Room (G-30) double door after selecting it (lighter leaf shade on the navy roof).
import { chromium } from '@playwright/test';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 3, reducedMotion: 'reduce' })).newPage(); page.setDefaultTimeout(240000);
await page.goto('http://127.0.0.1:3924/?floor=GF'); await page.waitForFunction(() => window.__doorLeaves && window.__roofNames); await page.waitForTimeout(3000);
await page.mouse.click(829, 578); await page.waitForTimeout(2500);
const p = await page.evaluate(() => { const r = window.__roofNames.labels(0).find(l => l.code === 'G-30'); return window.__roofNames.project(r.id); });
await page.screenshot({ path: 'artifacts/perf/door-leaves-double-2026-12-13/screenshots/crop-GF-G-30-selected-dpr3.png', clip: { x: p.x - 130, y: p.y - 60, width: 260, height: 150 } });
await browser.close();
