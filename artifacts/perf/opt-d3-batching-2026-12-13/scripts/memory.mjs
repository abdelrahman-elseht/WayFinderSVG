// Draw calls and GPU resources per floor with GF, 01 and 02 resident (dev build exposes window.__roofNames.drawCalls()). node memory.mjs <devUrl>
import { chromium } from 'playwright'; import fs from 'node:fs';
const browser = await chromium.launch({ channel: 'chrome', headless: false, ignoreDefaultArgs: ['--enable-unsafe-swiftshader'], args: ['--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
await page.goto(process.argv[2], { waitUntil: 'load' });
await page.waitForSelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas', { timeout: 120000 });
const out = {};
const read = () => page.evaluate(() => { const r = window.__roofNames?.drawCalls?.(); return r ? { draw_calls_per_frame: r.withText, roof_text_draw_calls: r.textCalls, textures: r.textures, geometries: r.geometries } : null; });
for (const f of ['GF', '01', '02', 'GF']) {
  await page.selectOption('[data-testid="floor-select"]', f);
  await page.waitForFunction(v => document.querySelector('[data-testid="floor-select"]')?.value === v && document.querySelector('[data-testid="floor-map"]')?.getAttribute('data-drawing-ready') === 'true', f, { timeout: 120000 });
  await page.waitForTimeout(4000);
  out[`after visiting ${f}${Object.keys(out).length === 3 ? ' (second visit)' : ''}`] = await read();
}
fs.writeFileSync('memory.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
await browser.close();
