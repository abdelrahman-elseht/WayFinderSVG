// Draw calls for doors per floor and the door-click flow. Dev server on 3924.
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const out = 'artifacts/perf/door-leaves-double-2026-12-13';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const result = {};
for (const floor of ['GF', '01', '02']) {
  const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 }, reducedMotion: 'reduce' })).newPage(); page.setDefaultTimeout(240000);
  await page.goto(`http://127.0.0.1:3924/?floor=${floor}`); await page.waitForFunction(() => window.__doorLeaves); await page.waitForTimeout(3000);
  const before = await page.evaluate(() => window.__doorLeaves.renderFrames());
  await page.waitForTimeout(2000);
  const after = await page.evaluate(() => window.__doorLeaves.renderFrames());
  result[floor] = { ...(await page.evaluate(() => window.__doorLeaves.drawCalls())), leaves: await page.evaluate(() => window.__doorLeaves.count), idleRenderedFramesOver2s: after - before };
  if (floor === 'GF') {
    await page.mouse.click(829, 578); await page.waitForTimeout(2500);
    const text = await page.locator('body').innerText();
    result.click = { at: [829, 578], detailsShowMeetingRoom: /Meeting Room/.test(text.split('Select a room')[0] ?? text), snippet: text.match(/Meeting Room[^\n]*/g)?.slice(0, 3), unconfirmedNote: /unconfirmed|not confirmed|unverified|not been verified/i.test(text) };
    await page.screenshot({ path: `${out}/screenshots/GF-door-click-G-30.png` });
  }
  await page.context().close();
}
fs.writeFileSync(`${out}/perf-draws.json`, JSON.stringify(result, null, 2)); console.log(JSON.stringify(result, null, 2));
await browser.close();
