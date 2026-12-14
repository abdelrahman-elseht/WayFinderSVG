// Real-GPU screen recording (ffmpeg gdigrab, 60 fps) of the normal-view tap: click on a block on the map, the full card opens at once (160 ms fade + scale from .97).
// Usage: node record-tap.mjs NAME   (BASE env = server). Writes video/NAME.raw.mp4, NAME.timeline.json, NAME-clip.mp4, NAME.frames.json
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { open, sleep, OUT } from './lib.mjs';
const name = process.argv[2] ?? 'tap-en';
const { page, errors, close } = await open({});
await page.evaluate(() => {
  window.__tl = [];
  const loop = () => { const p = document.querySelector('.room-popup-plate'); const cs = p ? getComputedStyle(p) : null; window.__tl.push([Date.now(), cs ? +cs.opacity : -1, cs ? cs.transform : '', !!document.querySelector('.room-popup[data-pop]')]); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
});
const file = `${OUT}/video/${name}.raw.mp4`;
const ff = spawn('ffmpeg', ['-y', '-f', 'gdigrab', '-framerate', '60', '-draw_mouse', '1', '-offset_x', '8', '-offset_y', '87', '-video_size', '1920x1080', '-i', 'desktop', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '12', '-pix_fmt', 'yuv420p', file], { stdio: ['pipe', 'ignore', 'ignore'] });
await sleep(1800);
await page.mouse.move(885, 700, { steps: 15 }); await sleep(400);
const t0 = Date.now();
await page.mouse.click(885, 640);
await page.locator('[data-testid="room-details"]').waitFor({ state: 'visible' });
await sleep(2200);
ff.stdin.write('q'); await new Promise(r => ff.on('close', r));
const tl = await page.evaluate(() => window.__tl);
fs.writeFileSync(`${OUT}/video/${name}.timeline.json`, JSON.stringify({ clickAt: t0, tl }));
const open_i = tl.findIndex(r => r[0] >= t0 && r[1] > 0);
const full_i = tl.findIndex((r, i) => i >= open_i && r[1] >= .999 && r[2] === 'none');
console.log('opacity>0 at', tl[open_i]?.[0] - t0, 'ms; full at', tl[full_i]?.[0] - t0, 'ms; rAF frames in open', full_i - open_i + 1, 'errors', errors.filter(e => !/404/.test(e)));
await close();
