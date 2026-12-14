// Real-GPU screen recording (ffmpeg gdigrab, 60 fps, client area at offset 8,87 of the 2560x1440 desktop) of the Follow view approach.
// Usage: node record-follow.mjs NAME [--reduced] [--code G-29] [--lang en]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { open, sleep, OUT } from './lib.mjs';
const name = process.argv[2] ?? 'follow'; const reduced = process.argv.includes('--reduced');
const arg = (flag, fallback) => { const i = process.argv.indexOf(flag); return i > 0 ? process.argv[i + 1] : fallback; };
const code = arg('--code', 'G-29'); const lang = arg('--lang', 'en');
fs.mkdirSync(`${OUT}/video`, { recursive: true });
const { page, errors, close } = await open({ follow: true, reduced, lang });
await page.addInitScript(() => {});
await page.evaluate(() => {
  window.__tl = [];
  const q = s => document.querySelector(s);
  const loop = () => { const sh = q('.room-popup'); const l = q('.room-popup-label'); window.__tl.push([Date.now(), +(q('.room-popup-plate')?.style.opacity ?? -1), +(l?.style.opacity ?? -1), +(sh?.style.transform.match(/scale\(([^)]*)\)/)?.[1] ?? -1), +(q('.room-popup-content')?.style.opacity ?? -1)]); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
});
await page.locator('.mode-tabs button').nth(0).click();
await page.locator('#room-search').fill(code);
await page.locator('[data-room-id]').first().click();
await page.locator('[data-testid="room-details"]').waitFor({ state: 'visible' });
await sleep(1500);
const file = `${OUT}/video/${name}.raw.mp4`;
const ff = spawn('ffmpeg', ['-y', '-f', 'gdigrab', '-framerate', '60', '-draw_mouse', '0', '-offset_x', '8', '-offset_y', '87', '-video_size', '1920x1080', '-i', 'desktop', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '12', '-pix_fmt', 'yuv420p', file], { stdio: ['pipe', 'ignore', 'ignore'] });
await sleep(1500);
const t0 = Date.now();
await page.locator('[data-testid="room-details"] .detail-actions .primary-button').click();
await page.locator('.route-result.ok').waitFor({ state: 'visible' });
await page.locator('[data-testid="route-scrubber-slider"]').waitFor({ state: 'visible' });
for (let i = 0; i < 400; i++) { const v = await page.locator('[data-testid="route-scrubber-slider"]').getAttribute('aria-valuenow'); if (Number(v) >= 100) break; await sleep(100); }
await sleep(2000);
ff.stdin.write('q'); await new Promise(r => ff.on('close', r));
const tl = await page.evaluate(() => window.__tl);
fs.writeFileSync(`${OUT}/video/${name}.timeline.json`, JSON.stringify({ clickAt: t0, tl }));
console.log('frames logged', tl.length, 'errors', errors.filter(e => !/404/.test(e)));
await close();
