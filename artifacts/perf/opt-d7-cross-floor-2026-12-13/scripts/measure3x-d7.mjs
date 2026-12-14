// Wayfinding kiosk perf baseline at 3x CPU throttle, real GPU, production build (survey S1-S7).
// Evidence script, not part of the app. Reuses frame/long-task metric code from baseline-2026-12-12/measure.mjs.
// Usage (TEMP/TMP on E:, server running on 127.0.0.1:3940):
//   node measure3x.mjs --mode full --runs 5 --out-dir <dir>      interleaved measured runs -> baseline.json
//   node measure3x.mjs --mode probe --out-dir <dir>               one run per scenario, prints a summary, no evidence
//   node measure3x.mjs --mode profile --out-dir <dir>             one CPU-profiled run per scenario -> profiles/
//   node measure3x.mjs --mode report --out-dir <dir>              rebuild baseline.md from baseline.json (no browser)
// Headed Chrome (channel chrome), no SwiftShader flags. One browser window open at a time.
import { chromium } from 'playwright';
import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, cur, i, all) => {
  if (cur.startsWith('--')) acc.push([cur.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : 'true']);
  return acc;
}, []));
const URL_UNDER_TEST = args.url ?? 'http://127.0.0.1:3940/';
const OUT = args['out-dir'];
const MODE = args.mode ?? 'full';
const RUNS = Number(args.runs ?? 5);
const CPU_RATE = 3;
const BUILD_DIR = args['build-dir'] ?? 'F:/projects/WaySvgOpt/apps/web/.next-perf-3x';
const PROFILE_DIR = path.join(OUT, 'profiles');
const SHOT_DIR = path.join(OUT, 'screens');
// Windows display 2 is 2560x1440 at (1080,309). No monitor is 4K, so the 4K window is larger than the screen.
const ONLY = args.only ? args.only.split(',') : null; // e.g. --only 1080 : skip the 4k condition
const CONDITIONS_ALL = {
  '1080': { viewport: [1920, 1080], window: [1920, 1200], position: [1080, 309], scenarios: (args.scen ? args.scen.split(',') : ['S1', 'S2', 'S34']) },
  '4k': { viewport: [3840, 2160], window: [3840, 2200], position: [1080, 0], scenarios: ['S1', 'S2'] },
};
const CONDITIONS = Object.fromEntries(Object.entries(CONDITIONS_ALL).filter(([k]) => !ONLY || ONLY.includes(k)));
const DWELL_MS = Number(args.dwell ?? 0);
const CLICK_DELAY_MS = Number(args['click-delay'] ?? 0); // S2 only: wait after the transition dialog shows, like a visitor reading it (0 = harness default) // S34 only: wait this long after map ready before the first floor change (0 = harness default)
const GPU_ARGS = ['--use-angle=d3d11', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'];
const IGNORE_ARGS = ['--enable-unsafe-swiftshader', '--use-angle=swiftshader-webgl', '--use-angle=swiftshader', '--use-gl=swiftshader'];
const ROUTE_DEST_SEARCH = 'Audit';          // G-05 Auditorium, Ground Floor (same-floor route)
const CROSS_DEST_LABEL = 'First Floor';    // destination on floor 01 for GF to 01 route

const sleep = ms => new Promise(r => setTimeout(r, ms));
const round = (v, d = 1) => (v == null || Number.isNaN(v) ? null : Math.round(v * 10 ** d) / 10 ** d);
const pct = (xs, p) => { const s = xs.filter(x => typeof x === 'number' && !Number.isNaN(x)).sort((a, b) => a - b); return s.length ? s[Math.floor(p * (s.length - 1))] : null; };
const median = xs => { const v = xs.filter(x => typeof x === 'number' && !Number.isNaN(x)).sort((a, b) => a - b); if (!v.length) return null; const m = Math.floor(v.length / 2); return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
const metricOf = (m, name) => m.metrics.find(x => x.name === name)?.value ?? 0;

// Runs inside the page before any page script. Frame recorder samples DOM state on every rAF.
function initPage() {
  const P = { fcp: null, lcp: null, longtasks: [], mapReady: null };
  window.__perf = P;
  const observe = (type, cb) => { try { new PerformanceObserver(list => list.getEntries().forEach(cb)).observe({ type, buffered: true }); } catch (e) { /* unsupported */ } };
  observe('paint', e => { if (e.name === 'first-contentful-paint') P.fcp = e.startTime; });
  observe('largest-contentful-paint', e => { P.lcp = e.startTime; });
  observe('longtask', e => P.longtasks.push({ start: e.startTime, dur: e.duration }));
  const check = () => {
    if (P.mapReady !== null) return;
    if (document.querySelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas')) { P.mapReady = performance.now(); mo.disconnect(); }
  };
  const mo = new MutationObserver(check);
  mo.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-drawing-ready'] });
  window.__rec = null;
  window.__startRec = () => {
    const rec = { times: [], samples: [], running: true };
    window.__rec = rec;
    const loop = () => {
      if (!rec.running) return;
      const now = performance.now();
      rec.times.push(now);
      const fm = document.querySelector('[data-testid="floor-map"]');
      const p = document.querySelector('progress.playback-progress');
      rec.samples.push({
        t: now,
        p: p ? p.value : null,
        f: document.querySelector('[data-testid="floor-select"]')?.value ?? null,
        ready: fm ? fm.getAttribute('data-drawing-ready') : null,
        tr: document.querySelector('[data-testid="floor-transition-status"]')?.textContent?.replace(/\s+/g, ' ').slice(0, 80) ?? null,
        done: document.querySelector('[data-testid="playback-toggle"]')?.disabled ?? null,
      });
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    return performance.now();
  };
  window.__stopRec = () => { const rec = window.__rec; rec.running = false; return { times: rec.times, samples: rec.samples, t1: performance.now() }; };
}

// Playback window: first frame with progress above 0 until progress reaches 1 (or the toggle disables).
function playbackWindow(samples, after = -Infinity) {
  const s = samples.filter(x => x.t >= after);
  const start = s.find(x => (x.p ?? 0) > 0);
  if (!start) return null;
  const end = s.find(x => x.t >= start.t && ((x.p ?? 0) >= 1 || x.done === true)) ?? s.at(-1);
  return { t0: start.t, t1: end.t };
}

// Frame and main-thread stats over [w0, w1]. samples = CDP Performance.getMetrics snapshots (ms, page clock).
function windowStats(rec, longtasks, samples, w0, w1) {
  const ts = rec.times.filter(t => t >= w0 && t <= w1);
  const dts = []; for (let i = 1; i < ts.length; i++) dts.push(ts[i] - ts[i - 1]);
  const span = ts.length > 1 ? (ts.at(-1) - ts[0]) / 1000 : null;
  const lt = longtasks.filter(t => t.start >= w0 && t.start <= w1);
  // Per-bin main-thread cost: consecutive CDP snapshots (about 250 ms apart) inside the window.
  const bins = [];
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i];
    if (a.now < w0 || b.now > w1) continue;
    const frames = ts.filter(t => t > a.now && t <= b.now).length;
    if (frames > 0) bins.push({ frames, task: (b.task - a.task) / frames, script: (b.script - a.script) / frames, taskTotal: b.task - a.task, scriptTotal: b.script - a.script, framesTotal: frames });
  }
  const sumF = bins.reduce((s, b) => s + b.framesTotal, 0);
  return {
    frames: ts.length,
    window_ms: round(w1 - w0, 0),
    fps_avg: span ? round((ts.length - 1) / span, 1) : null,
    interval_p50_ms: round(pct(dts, 0.5), 1),
    interval_p95_ms: round(pct(dts, 0.95), 1),
    pct_frames_over_33ms: dts.length ? round(100 * dts.filter(d => d > 33).length / dts.length, 1) : null,
    frames_over_50ms: dts.filter(d => d > 50).length,
    longtask_count: lt.length,
    longtask_sum_ms: round(lt.reduce((s, t) => s + t.dur, 0), 0),
    longtask_max_ms: round(Math.max(0, ...lt.map(t => t.dur)), 0),
    task_ms_per_frame: sumF ? round(bins.reduce((s, b) => s + b.taskTotal, 0) / sumF, 2) : null,
    task_ms_per_frame_bin_median: round(median(bins.map(b => b.task)), 2),
    task_ms_per_frame_bin_p95: round(pct(bins.map(b => b.task), 0.95), 2),
    script_ms_per_frame: sumF ? round(bins.reduce((s, b) => s + b.scriptTotal, 0) / sumF, 2) : null,
    script_ms_per_frame_bin_p95: round(pct(bins.map(b => b.script), 0.95), 2),
    cpu_bins: bins.length,
  };
}

async function openSession(browser, cond) {
  const context = await browser.newContext({ viewport: { width: cond.viewport[0], height: cond.viewport[1] }, deviceScaleFactor: 1, isMobile: false, hasTouch: false, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  page.setDefaultTimeout(300000);
  await page.addInitScript(initPage);
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Performance.enable');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU_RATE });
  return { context, page, cdp };
}

function startSampler(page, cdp) {
  const s = { samples: [], running: true };
  s.done = (async () => {
    while (s.running) {
      const m = await cdp.send('Performance.getMetrics');
      const now = await page.evaluate(() => performance.now());
      s.samples.push({ now, task: metricOf(m, 'TaskDuration') * 1000, script: metricOf(m, 'ScriptDuration') * 1000 });
      await sleep(250);
    }
  })();
  return s;
}
async function stopSampler(s) { s.running = false; await s.done; return s.samples; }

async function startProfile(cdp, name) {
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
  await cdp.send('Profiler.start');
  return name;
}
async function stopProfile(cdp, name) {
  const { profile } = await cdp.send('Profiler.stop');
  mkdirSync(PROFILE_DIR, { recursive: true });
  const file = path.join(PROFILE_DIR, `${name}.cpuprofile`);
  writeFileSync(file, JSON.stringify(profile));
  return { file, bytes: JSON.stringify(profile).length };
}

async function gpuInfo(page) {
  return page.evaluate(() => {
    const canvas = document.querySelector('[data-testid="floor-map"] canvas');
    const gl = canvas && (canvas.getContext('webgl2') || canvas.getContext('webgl'));
    if (!gl) return { renderer: null, vendor: null, version: null };
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      vendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
      version: gl.getParameter(gl.VERSION),
    };
  });
}

async function drawCalls(page) {
  await sleep(300);
  return page.evaluate(() => { const f = window.__roofNames?.drawCalls; const r = f ? f() : null; return r ? { draw_calls_per_frame: r.withText, roof_text_draw_calls: r.textCalls, textures: r.textures, geometries: r.geometries } : null; });
}

async function selectAndRoute(page) {
  await page.getByRole('button', { name: 'Browse' }).first().click();
  const search = page.locator('#room-search');
  await search.click();
  await search.pressSequentially(ROUTE_DEST_SEARCH, { delay: 60 });
  const firstResult = page.locator('[data-room-id]').first();
  await firstResult.waitFor();
  await firstResult.click();
  const go = page.getByRole('button', { name: 'Go here' });
  await go.waitFor();
  const tTap = await page.evaluate(() => performance.now());
  await go.click();
  await page.locator('.route-result.ok').waitFor({ state: 'visible' });
  const tRoute = await page.evaluate(() => performance.now());
  return { tTap, tRoute };
}


// D7 no-scroll click: a kiosk visitor never scrolls the page. Click the centre of the part of the element that is already visible
// (clipped by every scrolling ancestor and the viewport) with a mouse event; record page and nested scroll so a scrolling click is detectable.
async function scrollState(page) { return page.evaluate(() => { const o = [window.scrollY]; for (const e of document.querySelectorAll('*')) if (e.scrollTop > 0) o.push(e.className + ':' + e.scrollTop); return o; }); }
async function clickVisible(page, locator) {
  const box = await locator.evaluate(el => {
    let r = el.getBoundingClientRect(); let left = r.left, top = r.top, right = r.right, bottom = r.bottom;
    for (let p = el.parentElement; p; p = p.parentElement) { const cs = getComputedStyle(p); if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') { const b = p.getBoundingClientRect(); left = Math.max(left, b.left); top = Math.max(top, b.top); right = Math.min(right, b.right); bottom = Math.min(bottom, b.bottom); } }
    left = Math.max(left, 0); top = Math.max(top, 0); right = Math.min(right, innerWidth); bottom = Math.min(bottom, innerHeight);
    return { x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top };
  });
  if (box.w < 4 || box.h < 4) throw new Error('target not visible without scrolling');
  const before = await scrollState(page);
  await page.mouse.click(box.x, box.y);
  const after = await scrollState(page);
  if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error('click scrolled: ' + JSON.stringify(before) + ' -> ' + JSON.stringify(after));
}

async function waitPlaybackDone(page, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const s = await page.evaluate(() => ({ p: document.querySelector('progress.playback-progress')?.value ?? null, done: document.querySelector('[data-testid="playback-toggle"]')?.disabled ?? null }));
    if ((s.p !== null && s.p >= 1) || s.done === true) return true;
    await sleep(250);
  }
  return false;
}

// S1: same-floor playback on GF (default start to Auditorium).
async function scenarioS1(page, cdp, profileName) {
  await page.evaluate(() => window.__startRec());
  const sampler = startSampler(page, cdp);
  if (profileName) await startProfile(cdp, profileName);
  const r = await selectAndRoute(page);
  const finished = await waitPlaybackDone(page, 180000);
  const rec = await page.evaluate(() => window.__stopRec());
  const samples = await stopSampler(sampler);
  const lt = await page.evaluate(() => window.__perf.longtasks);
  const prof = profileName ? await stopProfile(cdp, profileName) : null;
  const win = playbackWindow(rec.samples);
  if (!win) return { error: 'no playback window', playback_completed: finished };
  return {
    tap_to_route_visible_ms: round(r.tRoute - r.tTap, 0),
    playback_completed: finished,
    playback_duration_ms: round(win.t1 - win.t0, 0),
    ...windowStats(rec, lt, samples, win.t0, win.t1),
    profile: prof,
  };
}

// S2: cross-floor route GF to floor 01, lift chosen in the transition dialog. Covers S2 and S5.
async function scenarioS2(page, cdp, profileName) {
  await page.getByRole('button', { name: 'Navigate' }).first().click();
  const destVal = await page.$$eval('#destination-room option', (os, label) => os.find(o => new RegExp(label).test(o.textContent))?.value, CROSS_DEST_LABEL);
  if (!destVal) throw new Error(`no destination option containing "${CROSS_DEST_LABEL}"`);
  await page.evaluate(() => window.__startRec());
  const sampler = startSampler(page, cdp);
  if (profileName) await startProfile(cdp, profileName);
  await page.selectOption('#destination-room', destVal);
  const dialog = page.locator('[data-testid="transition-choice-dialog"]');
  await dialog.waitFor();
  const options = (await page.$$eval('[data-testid^="transition-choice-"]', bs => bs.map(b => b.dataset.testid))).filter(id => id !== 'transition-choice-dialog');
  const pickTestId = options.includes('transition-choice-elevator') ? 'transition-choice-elevator' : options[0];
  if (CLICK_DELAY_MS) await sleep(CLICK_DELAY_MS);
  const tChoice = await page.evaluate(() => performance.now());
  await page.locator(`[data-testid="${pickTestId}"]`).click();
  await page.locator('.route-result.ok').waitFor({ state: 'visible' });
  const tRoute = await page.evaluate(() => performance.now());
  const finished = await waitPlaybackDone(page, 240000);
  const rec = await page.evaluate(() => window.__stopRec());
  const samples = await stopSampler(sampler);
  const lt = await page.evaluate(() => window.__perf.longtasks);
  const prof = profileName ? await stopProfile(cdp, profileName) : null;
  const win = playbackWindow(rec.samples, tChoice);
  const after = rec.samples.filter(s => s.t >= tChoice);
  const switchSample = after.find(s => s.f === '01') ?? null;
  const firstFrameNew = after.find(s => s.f === '01' && s.ready === 'true') ?? null;
  return {
    longtasks_rel: lt.filter(t => t.start >= tChoice - 50).map(t => [round(t.start - tChoice, 0), round(t.dur, 0)]),
    switch_rel_ms: switchSample ? round(switchSample.t - tChoice, 0) : null,
    route_visible_rel_ms: round(tRoute - tChoice, 0),
    transition_options: options,
    transition_chosen: pickTestId,
    choice_to_route_visible_ms: round(tRoute - tChoice, 0),
    choice_to_floor_switch_ms: switchSample ? round(switchSample.t - tChoice, 0) : null,
    floor_switch_to_first_frame_ms: switchSample && firstFrameNew ? round(firstFrameNew.t - switchSample.t, 0) : null,
    playback_completed: finished,
    playback_duration_ms: win ? round(win.t1 - win.t0, 0) : null,
    ...(win ? windowStats(rec, lt, samples, tChoice, win.t1) : {}),
    profile: prof,
  };
}

// S3 first floor switch on a cold page (GF to 01), S4 revisit (01 to GF, then GF to 01 again).
async function scenarioS34(page, cdp) {
  if (DWELL_MS) await sleep(DWELL_MS);
  await page.evaluate(() => window.__startRec());
  const switchTo = async (floor, timeoutMs = 60000) => {
    const t0 = await page.evaluate(() => performance.now());
    await page.selectOption('[data-testid="floor-select"]', floor);
    await page.waitForFunction(f => document.querySelector('[data-testid="floor-select"]')?.value === f && document.querySelector('[data-testid="floor-map"]')?.getAttribute('data-drawing-ready') === 'true', floor, { timeout: timeoutMs, polling: 16 });
    await sleep(300);
    return t0;
  };
  const t0a = await switchTo('01');
  await sleep(1000);
  const rec1 = await page.evaluate(() => window.__rec.samples.slice());
  const lt1 = await page.evaluate(() => window.__perf.longtasks);
  const firstFrame = rec1.find(s => s.t >= t0a && s.f === '01' && s.ready === 'true');
  const first = {
    floor_change_to_first_frame_ms: firstFrame ? round(firstFrame.t - t0a, 0) : null,
    longtasks_rel: lt1.filter(t => t.start >= t0a - 1500 && t.start <= t0a + 2500).map(t => [round(t.start - t0a, 0), round(t.dur, 0)]),
    longtask_count_pm1s: lt1.filter(t => t.start >= t0a - 1000 && t.start <= t0a + 1000).length,
    longtask_sum_pm1s_ms: round(lt1.filter(t => t.start >= t0a - 1000 && t.start <= t0a + 1000).reduce((s, t) => s + t.dur, 0), 0),
  };
  await switchTo('GF');
  await sleep(1000);
  const t0b = await switchTo('01');
  await sleep(1000);
  const rec2 = await page.evaluate(() => window.__rec.samples.slice());
  const lt2 = await page.evaluate(() => window.__perf.longtasks);
  const revFrame = rec2.find(s => s.t >= t0b && s.f === '01' && s.ready === 'true');
  const revisit = {
    floor_change_to_first_frame_ms: revFrame ? round(revFrame.t - t0b, 0) : null,
    longtask_count_pm1s: lt2.filter(t => t.start >= t0b - 1000 && t.start <= t0b + 1000).length,
    longtask_sum_pm1s_ms: round(lt2.filter(t => t.start >= t0b - 1000 && t.start <= t0b + 1000).reduce((s, t) => s + t.dur, 0), 0),
  };
  await page.evaluate(() => window.__stopRec());
  return { first, revisit };
}

// S7 (same floor) / S8 (cross floor): the room is SELECTED, the visitor waits SPEC_DWELL_MS (reads the details), then taps "Go here".
// Measures the tap to route visible (S8: tap to transition dialog, then choice to route visible) and the long tasks while the selection is processed.
const SPEC_DWELL_MS = Number(args['spec-dwell'] ?? 1500);
const DIALOG_DWELL_MS = Number(args['dialog-dwell'] ?? SPEC_DWELL_MS);
async function scenarioSpec(page, cdp, cross) {
  if (cross) { await page.selectOption('[data-testid="floor-select"]', '01'); await page.waitForFunction(() => document.querySelector('[data-testid="floor-select"]')?.value === '01' && document.querySelector('[data-testid="floor-map"]')?.getAttribute('data-drawing-ready') === 'true', null, { timeout: 60000, polling: 50 }); await sleep(1500); }
  await page.getByRole('button', { name: 'Browse' }).first().click();
  const result = cross ? page.locator('[data-room-id^="B03-01-"]').nth(3) : (async () => { const search = page.locator('#room-search'); await search.click(); await search.pressSequentially(ROUTE_DEST_SEARCH, { delay: 60 }); return page.locator('[data-room-id]').first(); })();
  const target = await result;
  await target.waitFor();
  const tSel = await page.evaluate(() => performance.now());
  await clickVisible(page, target);
  const go = page.locator('.rp-go'); // CSS selector: getByRole polling walks the accessibility tree and costs a 40-50 ms main-thread task at 3x CPU, which a visitor never pays
  await go.waitFor();
  await sleep(SPEC_DWELL_MS);
  const lt = await page.evaluate(() => window.__perf.longtasks);
  const afterSelect = lt.filter(t => t.start >= tSel - 20 && t.start <= tSel + SPEC_DWELL_MS);
  const tTap = await page.evaluate(() => performance.now());
  await clickVisible(page, go);
  let tDialog = null; let tRoute;
  if (cross) {
    await page.locator('[data-testid="transition-choice-dialog"]').waitFor();
    tDialog = await page.evaluate(() => performance.now());
    await sleep(DIALOG_DWELL_MS);
    const dialogLong = (await page.evaluate(() => window.__perf.longtasks)).filter(t => t.start >= tDialog);
    const options = (await page.$$eval('[data-testid^="transition-choice-"]', bs => bs.map(b => b.dataset.testid))).filter(id => id !== 'transition-choice-dialog');
    const pick = options.includes('transition-choice-elevator') ? 'transition-choice-elevator' : options[0];
    const tChoice = await page.evaluate(() => performance.now());
    await clickVisible(page, page.locator('[data-testid="' + pick + '"]'));
    await page.locator('.route-result.ok').waitFor({ state: 'visible' });
    tRoute = await page.evaluate(() => performance.now());
    return { dialog_longtask_max_ms: round(Math.max(0, ...dialogLong.map(t => t.dur)), 0), dialog_longtask_count: dialogLong.length, select_longtask_max_ms: round(Math.max(0, ...afterSelect.map(t => t.dur)), 0), select_longtask_count: afterSelect.length, go_to_dialog_ms: round(tDialog - tTap, 0), choice_to_route_visible_ms: round(tRoute - tChoice, 0), tap_to_route_visible_ms: round((tDialog - tTap) + (tRoute - tChoice), 0) };
  }
  await page.locator('.route-result.ok').waitFor({ state: 'visible' });
  tRoute = await page.evaluate(() => performance.now());
  return { select_longtask_max_ms: round(Math.max(0, ...afterSelect.map(t => t.dur)), 0), select_longtask_count: afterSelect.length, tap_to_route_visible_ms: round(tRoute - tTap, 0) };
}

// S6: draw calls per frame per floor. __roofNames exists only in non-production builds, so this runs against the dev server.
async function scenarioS6(browser) {
  const cond = CONDITIONS['1080'];
  const { context, page } = await openSession(browser, cond);
  const out = { url: URL_UNDER_TEST, note: 'dev build (__roofNames is disabled when NODE_ENV is production); draw calls are scene-graph counts, not timing' };
  await page.goto(URL_UNDER_TEST, { waitUntil: 'load', timeout: 300000 });
  await page.waitForFunction(() => window.__perf.mapReady !== null, null, { timeout: 300000, polling: 100 });
  out.GF = await drawCalls(page);
  out.GF_floor_id = await page.evaluate(() => document.querySelector('[data-testid="floor-select"]')?.value ?? null);
  await page.selectOption('[data-testid="floor-select"]', '01');
  await page.waitForFunction(() => document.querySelector('[data-testid="floor-select"]')?.value === '01' && document.querySelector('[data-testid="floor-map"]')?.getAttribute('data-drawing-ready') === 'true', null, { timeout: 120000, polling: 100 });
  out['01'] = await drawCalls(page);
  await context.close();
  return out;
}

async function runScenario(browser, condName, scen, profileName) {
  const cond = CONDITIONS[condName];
  const { context, page, cdp } = await openSession(browser, cond);
  const out = { condition: condName, scenario: scen };
  try {
    out.gpu = await (async () => { await page.goto(URL_UNDER_TEST, { waitUntil: 'load', timeout: 300000 }); await page.waitForFunction(() => window.__perf.mapReady !== null, null, { timeout: 300000, polling: 100 }); return gpuInfo(page); })();
    // Cold metrics were captured by the goto above; read them from the page.
    out.cold = await page.evaluate(() => { const nav = performance.getEntriesByType('navigation')[0]; const P = window.__perf; const lt = P.longtasks.filter(t => t.start <= P.mapReady); const r0 = v => Math.round(v); return { cold_ttfb_ms: r0(nav.responseStart), cold_fcp_ms: r0(P.fcp), cold_map_ready_ms: r0(P.mapReady), cold_longtask_count: lt.length, cold_longtask_sum_ms: r0(lt.reduce((s, t) => s + t.dur, 0)) }; });
    if (scen === 'S1') { out.S1 = await scenarioS1(page, cdp, profileName); }
    if (scen === 'S2') { out.S2 = await scenarioS2(page, cdp, profileName); }
    if (scen === 'S7' || scen === 'S8') { if (profileName) await startProfile(cdp, profileName); out[scen] = await scenarioSpec(page, cdp, scen === 'S8'); if (profileName) out[scen].profile = await stopProfile(cdp, profileName); }
    if (scen === 'S34') { if (profileName) await startProfile(cdp, profileName); out.S34 = await scenarioS34(page, cdp); if (profileName) out.S34.profile = await stopProfile(cdp, profileName); }
    if (MODE === 'probe') { mkdirSync(SHOT_DIR, { recursive: true }); await page.screenshot({ path: path.join(SHOT_DIR, `probe-${condName}-${scen}.png`) }); }
  } catch (e) {
    out.error = String(e.message ?? e).split('\n')[0];
    if (MODE === 'probe') { mkdirSync(SHOT_DIR, { recursive: true }); await page.screenshot({ path: path.join(SHOT_DIR, `probe-error-${condName}-${scen}.png`) }).catch(() => {}); }
  }
  await context.close();
  return out;
}

// --profile-dir <dir>: persistent Chrome profile, so the GPU shader disk cache is warm after the first run (the kiosk keeps its profile). Default: fresh profile per run (cold shader cache).
async function launch(condName) {
  const cond = CONDITIONS[condName];
  if (args['profile-dir']) return { version: () => 'persistent-profile', close: async () => {}, newContext: opts => chromium.launchPersistentContext(args['profile-dir'], { ...opts, channel: 'chrome', headless: false, ignoreDefaultArgs: IGNORE_ARGS, args: [...GPU_ARGS, `--window-size=${cond.window[0]},${cond.window[1]}`, `--window-position=${cond.position[0]},${cond.position[1]}`] }) };
  return chromium.launch({
    channel: 'chrome', headless: false, ignoreDefaultArgs: IGNORE_ARGS,
    args: [...GPU_ARGS, `--window-size=${cond.window[0]},${cond.window[1]}`, `--window-position=${cond.position[0]},${cond.position[1]}`],
  });
}

function loadDoc() { return existsSync(path.join(OUT, 'baseline.json')) ? JSON.parse(readFileSync(path.join(OUT, 'baseline.json'), 'utf8')) : null; }

async function main() {
  mkdirSync(OUT, { recursive: true });
  if (MODE === 'report') { writeFileSync(path.join(OUT, 'baseline.md'), markdown(loadDoc())); console.log('rewrote baseline.md'); return; }
  const runs = [];
  const buildId = readFileSync(path.join(BUILD_DIR, 'BUILD_ID'), 'utf8').trim();
  if (MODE === 'probe') {
    for (const condName of ['1080']) {
      for (const scen of CONDITIONS[condName].scenarios) {
        const browser = await launch(condName);
        const r = await runScenario(browser, condName, scen, null);
        console.log(JSON.stringify(r, null, 1).slice(0, 4000));
        await browser.close();
      }
    }
    return;
  }
  if (MODE === 's6') {
    const browser = await launch('1080');
    const r = await scenarioS6(browser);
    await browser.close();
    mkdirSync(OUT, { recursive: true });
    writeFileSync(path.join(OUT, 's6-draw-calls.json'), JSON.stringify(r, null, 1));
    console.log(JSON.stringify(r, null, 1));
    return;
  }
  if (MODE === 'profile') {
    for (const condName of Object.keys(CONDITIONS)) {
      for (const scen of CONDITIONS[condName].scenarios) {
        const browser = await launch(condName);
        const name = `${condName}-${scen}`;
        const r = await runScenario(browser, condName, scen, name);
        console.log(name, r.error ?? 'ok', JSON.stringify(r[scen]?.profile ?? null));
        await browser.close();
      }
    }
    return;
  }
  // Full: interleaved. Each run index visits every condition and scenario once.
  const browserVersionProbe = await (async () => { const b = await launch('1080'); const v = b.version(); await b.close(); return v; })();
  const doc = { meta: { url: URL_UNDER_TEST, build_id: buildId, browser: browserVersionProbe, cpu_rate: CPU_RATE, runs: RUNS, date: new Date().toISOString(), node: process.version, playwright: '1.63.0', conditions: CONDITIONS, notes: [] }, runs: [] };
  for (let r = 0; r < RUNS; r++) {
    for (const condName of Object.keys(CONDITIONS)) {
      for (const scen of CONDITIONS[condName].scenarios) {
        const browser = await launch(condName);
        const res = await runScenario(browser, condName, scen, null);
        await browser.close();
        doc.runs.push({ run: r + 1, ...res });
        console.log(`run ${r + 1} ${condName} ${scen} ${res.error ? 'ERROR ' + res.error : 'ok'}`);
        writeFileSync(path.join(OUT, 'baseline.json'), JSON.stringify(doc, null, 1));
      }
    }
  }
  writeFileSync(path.join(OUT, 'baseline.json'), JSON.stringify(doc, null, 1));
  writeFileSync(path.join(OUT, 'baseline.md'), markdown(doc));
  console.log('wrote baseline.json and baseline.md');
}

// ---- report ----
function flatten(obj, prefix = '', acc = {}) {
  for (const [k, v] of Object.entries(obj ?? {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'number') acc[key] = v;
    else if (v && typeof v === 'object' && !Array.isArray(v) && k !== 'profile') flatten(v, key, acc);
  }
  return acc;
}
function markdown(doc) {
  const L = [];
  const cells = (key, rs) => { const xs = rs.map(r => flatten(r)[key]).filter(x => typeof x === 'number'); if (!xs.length) return 'n/a'; return `${round(median(xs), 2)} (${round(Math.min(...xs), 2)} to ${round(Math.max(...xs), 2)}, n=${xs.length})`; };
  L.push('# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)', '');
  L.push(`- URL: ${doc.meta.url}`, `- Build ID: ${doc.meta.build_id} (production, NEXT_DIST_DIR=.next-perf-3x)`, `- Browser: Chrome ${doc.meta.browser} (headed, channel chrome; no SwiftShader args)`);
  L.push(`- CPU throttle: ${doc.meta.cpu_rate}x (Emulation.setCPUThrottlingRate). Runs per arm: ${doc.meta.runs}, interleaved. Cache disabled, localhost, no network throttle.`);
  L.push('- Cells: median (min to max, n runs). Units ms unless stated.', '');
  const groups = [
    ['S1 same-floor GF playback (1920x1080 DPR 1)', '1080', 'S1'],
    ['S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)', '1080', 'S2'],
    ['S3/S4 floor switch, cold page (1920x1080 DPR 1)', '1080', 'S34'],
    ['S7 same-floor speculative Go here (1920x1080)', '1080', 'S7'],
    ['S8 cross-floor speculative Go here (1920x1080)', '1080', 'S8'],
    ['S1 same-floor GF playback (3840x2160 DPR 1)', '4k', 'S1'],
    ['S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)', '4k', 'S2'],
  ];
  for (const [title, cond, scen] of groups) {
    const rs = doc.runs.filter(r => r.condition === cond && r.scenario === scen);
    if (!rs.length) { L.push(`## ${title}`, '', 'not measured', ''); continue; }
    const keys = [...new Set(rs.flatMap(r => Object.keys(flatten(r[scen]))))].sort();
    const gpu = [...new Set(rs.map(r => JSON.stringify(r.gpu)))];
    L.push(`## ${title}`, '', `GPU: ${gpu.join(' ; ')}`, '', '| Metric | median (range, n) |', '|---|---|');
    for (const k of keys) L.push(`| ${k} | ${cells(`${scen}.${k}`, rs)} |`);
    const cold = [...new Set(rs.map(r => JSON.stringify(flatten(r)['cold.cold_map_ready_ms'])))];
    L.push(`| cold_map_ready_ms (context) | ${cells('cold.cold_map_ready_ms', rs)} |`, '');
    const errs = rs.filter(r => r.error).map(r => `run ${r.run}: ${r.error}`);
    if (errs.length) L.push(`Errors: ${errs.join('; ')}`, '');
  }
  return L.join('\n') + '\n';
}

main().catch(e => { console.error('FATAL', e); process.exit(1); });
