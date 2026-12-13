// Follow view chunk is fetched only after the toggle is first turned on (dev server, unminified sizes).
import fs from 'node:fs';
import { chromium } from 'playwright';
import { BASE, sleep } from './lib.mjs';
import { startRoute } from './lib.mjs';
const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
const seen = [];
page.on('response', async r => { const u = r.url(); if (/\.js(\?|$)/.test(u) && /(Follow|follow|followFade|RouteScrubber)/.test(u) || /map-render|followCameraModel/.test(u)) seen.push({ url: u.replace(BASE, '/'), bytes: (await r.body().catch(() => Buffer.alloc(0))).length, at: Date.now() }); });
await page.goto(BASE, { waitUntil: 'load' });
await page.waitForFunction(() => document.querySelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas'));
await startRoute(page, 'gf', 'Lounge'); await sleep(1500);
const before = seen.length; const tToggle = Date.now(); const stamp = () => seen.map(x => ({ ...x, afterToggleMs: x.at - tToggle }));
await page.locator('[data-testid="follow-view-toggle"]').click(); await sleep(2500);
const res = { chunksBeforeToggle: before, chunksAfterToggle: seen.length, chunks: stamp() };
console.log(JSON.stringify(res, null, 1)); fs.writeFileSync(new URL('../lazy.json', import.meta.url), JSON.stringify(res, null, 2)); await b.close();
