// Evidence only: same-floor playback frame rate at 6x CPU throttle, 1920x1080, captions+voice ON vs OFF (CMS switches), interleaved runs.
import fs from 'node:fs'; import path from 'node:path';
import { open, startRoute, waitComplete, sleep, setSettings } from './lib.mjs';
const OUT = new URL('../', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const runs = [];
for (let i = 1; i <= 3; i++) for (const on of [true, false]) {
  setSettings(on, on);
  const s = await open({ out: path.join(OUT, 'raw'), name: `fps-${on}-${i}`, rate: 6 }); const { page } = s;
  await startRoute(page, 'gf', 'Lounge'); await waitComplete(page); await sleep(500);
  await page.locator('[data-testid="route-scrubber-slider"]').focus(); await page.keyboard.press('Home'); await sleep(500);
  await page.evaluate(() => { window.__rec.t = []; window.__rec.on = true; });
  await page.locator('[data-testid="playback-toggle"]').click(); await waitComplete(page);
  const t = await page.evaluate(() => { window.__rec.on = false; return window.__rec.t; });
  const gaps = t.slice(1).map((v, k) => v - t[k]).sort((a, b) => a - b); const secs = (t.at(-1) - t[0]) / 1000;
  const r = { captionsAndVoice: on, run: i, frames: t.length, seconds: Number(secs.toFixed(2)), fps: Number(((t.length - 1) / secs).toFixed(2)), p95GapMs: Math.round(gaps[Math.floor(gaps.length * .95)]), consoleErrors: s.errors.length };
  runs.push(r); console.log(JSON.stringify(r)); await s.close();
}
const avg = (on) => { const x = runs.filter(r => r.captionsAndVoice === on); return Number((x.reduce((n, r) => n + r.fps, 0) / x.length).toFixed(2)); };
const summary = { onAvgFps: avg(true), offAvgFps: avg(false), onVsOffPercent: Number(((avg(true) / avg(false) - 1) * 100).toFixed(1)), note: 'OFF still runs the step list and caption-index maths (needed for the side panel), so this isolates the caption strip and voice, not the whole feature; the earlier same-floor 6x figure is in artifacts/perf/scrubber-follow-2026-12-13/fps.' };
fs.writeFileSync(path.join(OUT, 'fps.json'), JSON.stringify({ summary, runs }, null, 2)); console.log(JSON.stringify(summary));
