// Evidence: video of the reading focus mask being dragged (handle drag, pointer follow, keyboard arrows) with a route showing. 1920x1080, en.
import fs from 'node:fs';
import { open, startRoute, openPanel, sleep, OUT, L, switchBy, pauseRoute } from './lib.mjs';
const s = await open({ video: true, name: 'mask', lang: 'en' }); const { page } = s;
await startRoute(page); await pauseRoute(page);
await openPanel(page); await switchBy(page, 'en', 'focusMask').click(); await sleep(400);
await page.keyboard.press('Escape'); await sleep(600);
const handle = page.locator('.qa-mask-handle'); const hb = await handle.boundingBox();
const x = hb.x + hb.width / 2; let y = hb.y + hb.height / 2;
await page.mouse.move(x, y); await page.mouse.down();
for (const target of [200, 500, 800, 350]) { const from = y; for (let i = 1; i <= 24; i++) { y = from + (target - from) * i / 24; await page.mouse.move(x, y); await sleep(25); } await sleep(300); }
await page.mouse.up(); await sleep(400);
// Pointer follow (mouse hover) and keyboard arrows.
for (let i = 0; i <= 30; i++) { await page.mouse.move(900, 300 + i * 18); await sleep(25); }
await sleep(300); await handle.focus(); for (let i = 0; i < 6; i++) { await page.keyboard.press('ArrowDown'); await sleep(150); }
await sleep(500);
const transforms = await page.evaluate(() => ['mask-top', 'mask-band', 'mask-bottom'].map(id => document.querySelector(`[data-testid="${id}"]`).style.transform));
fs.writeFileSync(`${OUT}mask-video.json`, JSON.stringify({ finalTransforms: transforms, consoleErrors: s.errors }, null, 2));
await s.close();
const dir = `${OUT}raw/mask-video`; const f = fs.readdirSync(dir).find(n => n.endsWith('.webm')); fs.renameSync(`${dir}/${f}`, `${OUT}focus-mask-drag.webm`); fs.rmSync(dir, { recursive: true });
console.log('video ok', transforms);
