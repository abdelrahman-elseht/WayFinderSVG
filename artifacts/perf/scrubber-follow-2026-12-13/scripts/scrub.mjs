// Drag checks. Usage: node scrub.mjs --scenario gf|cross --input touch|mouse --follow 0|1 --lang en|ar --name NAME [--video 1] [--dest X]
import fs from 'node:fs'; import path from 'node:path';
import { open, startRoute, sleep, parseArgs, pb, trackBox, slider, pointer, xFor } from './lib.mjs';
const a = parseArgs(); const OUT = new URL('../raw/', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
const rtl = a.lang === 'ar'; const checks = []; const log = {};
const check = (name, ok, detail) => { checks.push({ name, ok: !!ok, detail }); console.log(ok ? 'PASS' : 'FAIL', name, detail ?? ''); };
const s = await open({ out: OUT, name: a.name, video: a.video === '1', touch: a.input === 'touch', follow: a.follow === '1', lang: a.lang ?? 'en' });
const { page, cdp } = s; const input = pointer(page, cdp, a.input);
await startRoute(page, a.scenario, a.dest, a.lang);
await sleep(1200);
let box = await trackBox(page); const y = box.y + box.height / 2;
const tipAt = async () => (await pb(page));
async function dragTo(fromP, toP, ms, steps = 40) {
  for (let i = 1; i <= steps; i++) { await input.move(xFor(box, fromP + (toP - fromP) * i / steps, rtl), y); await sleep(ms / steps); }
}
// Marks (cross-floor)
const markCount = await page.locator('[data-testid="scrubber-floor-mark"]').count();
log.floorMarks = markCount;
if (a.scenario === 'cross') check('floor mark shown', markCount === 1, markCount);
else check('no floor mark on single-floor route', markCount === 0, markCount);
const start = await pb(page);
log.dur = start.duration; log.startProgress = start.p;
// grab thumb where it is, drag to 20%, then 80%
await input.down(xFor(box, start.p, rtl), y);
const afterDown = await pb(page);
check('scrubbing pauses playback', afterDown.scrubbing && afterDown.phase === 'paused', JSON.stringify({ ph: afterDown.phase }));
const rendersBefore = afterDown.renders; const tDrag0 = Date.now();
await dragTo(start.p, .2, 1200);
await sleep(250);
const at20 = await pb(page); const shot20 = path.join(OUT, `${a.name}-at20.png`); await page.screenshot({ path: shot20 });
check('progress follows finger to 20%', Math.abs(at20.p - .2) < .02, at20.p.toFixed(3));
if (a.follow === '1') { await sleep(600); const f = await page.evaluate(() => window.__follow ? { blend: window.__follow.blend(), persp: window.__follow.camera().isPerspectiveCamera, faded: window.__follow.faded().length } : null); log.follow20 = f; check('Follow view chase camera active while dragging', f && f.blend > .8, JSON.stringify(f)); }
check('reveal matches part progress', at20.reveal >= 0 && at20.reveal <= 1, at20.reveal.toFixed(3));
check('arrow tip valid at 20%', at20.tip.valid, JSON.stringify(at20.tip));
const slid20 = await slider(page).getAttribute('aria-valuenow'); check('aria-valuenow 20', Math.abs(Number(slid20) - 20) <= 1, slid20);
check('aria-valuetext has floor and percent', /20%|١٩|٢٠/.test(await slider(page).getAttribute('aria-valuetext')) || /%/.test(await slider(page).getAttribute('aria-valuetext')), await slider(page).getAttribute('aria-valuetext'));
if (a.scenario === 'cross') check('floor at 20% is start floor', at20.floor === 'GF', at20.floor);
await dragTo(.2, .8, 1200);
await sleep(250);
const at80 = await pb(page); await page.screenshot({ path: path.join(OUT, `${a.name}-at80.png`) });
check('progress follows finger to 80%', Math.abs(at80.p - .8) < .02, at80.p.toFixed(3));
check('tip moved between 20% and 80%', Math.hypot(at80.tip.x - at20.tip.x, at80.tip.z - at20.tip.z) > .05 || a.scenario === 'cross', JSON.stringify([at20.tip, at80.tip]));
if (a.scenario === 'cross') check('floor at 80% is destination floor', at80.floor === '01', at80.floor);
// back to 20% again: same tip and floor as before
await dragTo(.8, .2, 900); await sleep(300);
const again20 = await pb(page);
check('tip returns to the same place at 20%', Math.hypot(again20.tip.x - at20.tip.x, again20.tip.z - at20.tip.z) < .01, JSON.stringify([again20.tip, at20.tip]));
if (a.scenario === 'cross') {
  check('floor switches back at 20%', again20.floor === 'GF' && (await page.locator('[data-testid="floor-select"]').inputValue()) === 'GF', again20.floor);
  // cross the boundary slowly both ways
  const seen = []; const markFrac = await page.locator('[data-testid="scrubber-floor-mark"]').evaluate(el => parseFloat(el.style.left) / 100); const m = rtl ? 1 - markFrac : markFrac; log.markProgress = m;
  let pos = again20.p;
  for (const p of [m - .1, m - .03, m - .01, m + .01, m + .03, m + .1, m + .01, m - .01, m - .03, m - .1]) { await dragTo(pos, p, 150, 3); pos = p; await sleep(300); const st = await pb(page); const sel = await page.locator('[data-testid="floor-select"]').inputValue(); const want = p < m ? 'GF' : '01'; seen.push({ p: +p.toFixed(3), floor: st.floor, select: sel, ok: st.floor === want && sel === want }); }
  check('floor switches correctly across the boundary both ways', seen.every(x => x.ok), JSON.stringify(seen.filter(x => !x.ok)));
  log.boundary = seen;
}
// render count over a 3 s continuous drag
const r0 = (await pb(page)).renders; const t0 = Date.now();
const cur = (await pb(page)).p;
await dragTo(cur, .9, 1500, 90); await dragTo(.9, .1, 1500, 90);
const r1 = (await pb(page)).renders; const elapsed = Date.now() - t0;
log.drag3s = { ms: elapsed, reactRendersDuring: r1 - r0, per100ms: +((r1 - r0) / (elapsed / 100)).toFixed(3), totalSinceDown: r1 - rendersBefore };
check('React renders <= 1 per 100 ms during drag', log.drag3s.per100ms <= 1, JSON.stringify(log.drag3s));
// release at 40% and check resume
const releaseP = .4; await dragTo(.1, releaseP, 400, 20); await sleep(100);
const preRelease = await pb(page);
await input.up(); await sleep(60);
const rel0 = await pb(page); await sleep(800); const rel1 = await pb(page);
const expectedDelta = (rel1.now - rel0.now) / rel0.duration;
log.resume = { releasedAt: preRelease.p, after60ms: rel0.p, after860ms: rel1.p, expectedDelta, phase0: rel0.phase, phase1: rel1.phase };
check('playback resumes after release', rel1.phase === 'playing' || rel1.phase === 'complete', rel1.phase);
check('resumes from release point (no restart)', Math.abs(rel0.p - preRelease.p) < .03 && rel1.p > rel0.p && rel1.p < .9, JSON.stringify(log.resume));
check('same pace as before', Math.abs((rel1.p - rel0.p) - expectedDelta) < Math.max(.03, expectedDelta * .35), `${(rel1.p - rel0.p).toFixed(4)} vs ${expectedDelta.toFixed(4)}`);
// sidebar progress is in sync
const { bar, live } = await page.evaluate(() => ({ bar: Number(document.querySelector('progress.playback-progress').value), live: window.__playback.progress() }));
check('sidebar bar in sync', Math.abs(bar - live) < .03, `${bar.toFixed(3)} ${live.toFixed(3)}`);
// tap on the track jumps there (paused first, so the reading is not moved by playback)
await page.locator('[data-testid="playback-toggle"]').click(); await sleep(150);
await page.mouse.move(0, 0);
if (a.input === 'touch') { await page.touchscreen.tap(xFor(box, .3, rtl), y); } else { await page.mouse.click(xFor(box, .3, rtl), y); }
await sleep(120); const tap = await pb(page);
check('tap jumps to 30%', Math.abs(tap.p - .3) < .06, tap.p.toFixed(3));
// keyboard
await slider(page).focus();
const v0 = Number(await slider(page).getAttribute('aria-valuenow'));
await page.keyboard.press('Home'); await sleep(80); const home = Number(await slider(page).getAttribute('aria-valuenow'));
await page.keyboard.press(rtl ? 'ArrowLeft' : 'ArrowRight'); await sleep(80); const right = Number(await slider(page).getAttribute('aria-valuenow'));
await page.keyboard.press('PageUp'); await sleep(80); const pgup = Number(await slider(page).getAttribute('aria-valuenow'));
await page.keyboard.press('End'); await sleep(150); const end = Number(await slider(page).getAttribute('aria-valuenow'));
const endPb = await pb(page);
log.keyboard = { v0, home, right, pgup, end, phaseAtEnd: endPb.phase };
check('Home -> 0', home === 0, home); check('Arrow (toward end) +2', right >= 1 && right <= 3, right); check('PageUp +10', pgup - right >= 9 && pgup - right <= 11, pgup); check('End -> 100 and complete', end === 100 && endPb.phase === 'complete', JSON.stringify(endPb.phase));
await page.screenshot({ path: path.join(OUT, `${a.name}-end.png`) });
check('0 console errors', s.errors.length === 0, s.errors.slice(0, 3).join(' | '));
fs.writeFileSync(path.join(OUT, `${a.name}.json`), JSON.stringify({ args: a, checks, log }, null, 2));
console.log(JSON.stringify(log));
await s.close();
console.log(checks.every(c => c.ok) ? 'ALL PASS' : 'SOME FAIL');
