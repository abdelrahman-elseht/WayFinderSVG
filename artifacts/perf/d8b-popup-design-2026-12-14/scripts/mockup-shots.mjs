// Screenshots of the approved mockup (popup-option-a-v5.html) at 1920x1080: tap scene with the card open, and the follow scene paused at three moments
// of its 3.4 s cycle (far = label, mid = card growing with the body just starting to fade in, near = full card).
import { chromium } from 'playwright';
import { OUT, sleep } from './lib.mjs';
const MOCK = 'file:///F:/projects/WaySvgOpt/artifacts/perf/d8-room-popup-2026-12-14/mockups/popup-option-a-v5.html';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await page.goto(MOCK);
await sleep(300);
const scenes = page.locator('.scene');
await page.locator('#tap-block').click(); await sleep(400);
await scenes.nth(0).screenshot({ path: `${OUT}/shots/mockup-tap-open.png` });
await page.locator('#tap-close').click(); await sleep(300);
const at = async (name, fraction) => {
  await page.evaluate(f => document.getAnimations().forEach(a => { a.pause(); a.currentTime = f * 3400; }), fraction);
  await sleep(150);
  await scenes.nth(1).screenshot({ path: `${OUT}/shots/mockup-follow-${name}.png` });
};
await at('far', .1); await at('mid', .43); await at('near', .7);
await browser.close();
