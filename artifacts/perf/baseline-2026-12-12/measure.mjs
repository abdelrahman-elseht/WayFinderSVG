// Wayfinding baseline measurement (Playwright + CDP). Evidence script, not part of the app.
// Usage (from repo root, TEMP/TMP on E:):
//   node artifacts/perf/baseline-2026-12-12/measure.mjs [--url http://127.0.0.1:3900/] [--viewport 1920x1080] [--dpr 1]
//        [--viewport-4k 3840x2160] [--runs 3] [--out-dir <dir>] [--plan full|trace|report]
// Plan "full": 6x CPU throttle at --viewport (3 runs), unthrottled comparison (1 run), 6x CPU at 4K (1 run, cold + route).
// Localhost kiosk setup: no network throttle. Cache is disabled for every load.
// Plan "trace": one throttled route run with a Chrome trace written to <out-dir>/trace-route.json.
// Plan "report": rebuild baseline.md from an existing baseline.json (no browser).
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, cur, i, all) => {
  if (cur.startsWith('--')) acc.push([cur.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : 'true']);
  return acc;
}, []));
const URL_UNDER_TEST = args.url ?? 'http://127.0.0.1:3900/';
const OUT_DIR = args['out-dir'] ?? 'F:/projects/WaySvgOpt/artifacts/perf/baseline-2026-12-12';
const VIEWPORT = args.viewport ?? '1920x1080';
const DPR = Number(args.dpr ?? 1);
const VIEWPORT_4K = args['viewport-4k'] ?? '3840x2160';
const RUNS = Number(args.runs ?? 3);
const PLAN = args.plan ?? 'full';
const REPO = 'F:/projects/WaySvgOpt';
const NEXT_CHUNKS = path.join(REPO, 'apps/web/.next/static/chunks');
const SCREEN_DIR = path.join(OUT_DIR, 'screenshots');
mkdirSync(SCREEN_DIR, { recursive: true });
const ROUTE_DEST_SEARCH = 'Audit';          // G-05 Auditorium, Ground Floor
const CROSS_START_LABEL = 'First Floor';    // start room on floor 01

const sleep = ms => new Promise(r => setTimeout(r, ms));
const round = (v, d = 1) => (v == null || Number.isNaN(v) ? null : Math.round(v * 10 ** d) / 10 ** d);
const median = xs => { const v = xs.filter(x => typeof x === 'number' && !Number.isNaN(x)).sort((a, b) => a - b); if (!v.length) return null; const m = Math.floor(v.length / 2); return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
const mb = bytes => round(bytes / 1048576, 2);

// Runs inside the page before any page script.
function initPage() {
  const P = { fcp: null, lcp: null, longtasks: [], mapReady: null };
  window.__perf = P;
  const observe = (type, cb) => { try { new PerformanceObserver(list => list.getEntries().forEach(cb)).observe({ type, buffered: true }); } catch (e) { /* unsupported */ } };
  observe('paint', e => { if (e.name === 'first-contentful-paint') P.fcp = e.startTime; });
  observe('largest-contentful-paint', e => { P.lcp = e.startTime; });
  observe('longtask', e => P.longtasks.push({ start: e.startTime, dur: e.duration }));
  // Map ready = WebGL canvas mounted AND the SVG drawing preview removed (WayfindingApp readyDrawing set from FloorMap useFrame after the ink texture loads).
  const check = () => {
    if (P.mapReady !== null) return;
    if (document.querySelector('[data-testid="floor-map"] canvas') && !document.querySelector('.map-drawing-preview')) { P.mapReady = performance.now(); mo.disconnect(); }
  };
  const mo = new MutationObserver(check);
  mo.observe(document, { childList: true, subtree: true });
  window.__rec = null;
  window.__startRec = withDom => {
    const rec = { times: [], samples: [], withDom, running: true };
    window.__rec = rec;
    const loop = () => {
      if (!rec.running) return;
      const now = performance.now();
      rec.times.push(now);
      if (rec.withDom) {
        const p = document.querySelector('progress.playback-progress');
        rec.samples.push({
          t: now,
          p: p ? p.value : null,
          f: document.querySelector('[data-testid="floor-select"]')?.value ?? null,
          tr: document.querySelector('[data-testid="floor-transition-status"]')?.textContent?.replace(/\s+/g, ' ').slice(0, 80) ?? null,
          done: document.querySelector('[data-testid="playback-toggle"]')?.disabled ?? null,
        });
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    return performance.now();
  };
  window.__stopRec = () => { const rec = window.__rec; rec.running = false; return { times: rec.times, samples: rec.samples, t1: performance.now() }; };
}

// Playback window from per-frame samples: first frame with progress above 0 until progress reaches 1 (or the toggle disables).
function playbackWindow(samples, after = -Infinity) {
  const s = samples.filter(x => x.t >= after);
  const start = s.find(x => (x.p ?? 0) > 0);
  if (!start) return null;
  const end = s.find(x => x.t >= start.t && ((x.p ?? 0) >= 1 || x.done === true)) ?? s.at(-1);
  return { t0: start.t, t1: end.t };
}
function statsOrNull(rec, lt, win) {
  if (!win) return { fps_avg: null, fps_p5: null, fps_min: null, frames: null, frames_over_50ms: null, longtasks_count: null, longtasks_sum_ms: null, window_ms: null };
  return frameStats(rec.times, lt, win.t0, win.t1);
}

function frameStats(allTimes, longtasks, w0, w1) {
  const times = allTimes.filter(t => t >= w0 && t <= w1);
  const dts = [];
  for (let i = 1; i < times.length; i++) dts.push(times[i] - times[i - 1]);
  const sorted = [...dts].sort((a, b) => a - b);
  const p95 = sorted.length ? sorted[Math.floor(0.95 * (sorted.length - 1))] : null;
  const span = times.length > 1 ? (times.at(-1) - times[0]) / 1000 : null;
  const lt = longtasks.filter(t => t.start >= w0 && t.start <= w1);
  return {
    frames: times.length,
    window_ms: round(w1 - w0, 0),
    fps_avg: span ? round((times.length - 1) / span, 1) : null,
    fps_p5: p95 ? round(1000 / p95, 1) : null,           // slowest 5 percent of frame intervals
    fps_min: sorted.length ? round(1000 / sorted.at(-1), 1) : null,
    frames_over_50ms: dts.filter(d => d > 50).length,
    longtasks_count: lt.length,
    longtasks_sum_ms: round(lt.reduce((s, t) => s + t.dur, 0), 0),
  };
}

function createNetLog(cdp) {
  const reqs = new Map(); const bytes = new Map(); let count = 0;
  cdp.on('Network.requestWillBeSent', e => { count++; reqs.set(e.requestId, { url: e.request.url, type: e.type ?? null }); });
  cdp.on('Network.responseReceived', e => { const r = reqs.get(e.requestId); if (r) { r.type = e.type ?? r.type; r.status = e.response.status; r.mime = e.response.mimeType; } });
  cdp.on('Network.loadingFinished', e => bytes.set(e.requestId, e.encodedDataLength));
  return {
    snapshot() {
      const list = [...reqs.entries()].map(([id, r]) => ({ url: r.url, type: r.type, status: r.status, bytes: bytes.get(id) ?? 0 }));
      const total = list.reduce((s, r) => s + r.bytes, 0);
      const top10 = [...list].sort((a, b) => b.bytes - a.bytes).slice(0, 10);
      return { request_count: count, transfer_bytes: total, transfer_mb: mb(total), top10 };
    },
  };
}

async function openPage(browser, cond) {
  const [w, h] = cond.viewport.split('x').map(Number);
  const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: cond.dpr, isMobile: false, hasTouch: false, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  page.setDefaultTimeout(300000);
  await page.addInitScript(initPage);
  const cdp = await context.newCDPSession(page);
  const net = createNetLog(cdp);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  // Kiosk runs the app on the same machine as the server, so no network throttle is applied.
  if (cond.throttled) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  return { context, page, cdp, net };
}

async function heapMb(cdp) {
  await cdp.send('HeapProfiler.collectGarbage');
  const h = await cdp.send('Runtime.getHeapUsage');
  return { heap_used_mb: mb(h.usedSize), heap_total_mb: mb(h.totalSize) };
}

async function coldLoad(page, cdp, net, shotName) {
  await page.goto(URL_UNDER_TEST, { waitUntil: 'load', timeout: 300000 });
  await page.waitForFunction(() => window.__perf.mapReady !== null, null, { timeout: 300000, polling: 100 });
  const m = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    const P = window.__perf;
    return { ttfb_ms: nav.responseStart, dom_content_loaded_ms: nav.domContentLoadedEventEnd, load_event_ms: nav.loadEventEnd, fcp_ms: P.fcp, lcp_ms: P.lcp, map_ready_ms: P.mapReady, longtasks: P.longtasks };
  });
  const lt = m.longtasks.filter(t => t.start <= m.map_ready_ms);
  const tbtAll = lt.reduce((s, t) => s + Math.max(0, t.dur - 50), 0);
  const tbtWindow = lt.filter(t => t.start >= m.fcp_ms).reduce((s, t) => s + Math.max(0, t.dur - 50), 0);
  const snap = net.snapshot();
  const heap = await heapMb(cdp);
  if (shotName) await page.screenshot({ path: path.join(SCREEN_DIR, shotName) });
  return {
    ttfb_ms: round(m.ttfb_ms), fcp_ms: round(m.fcp_ms), lcp_ms: round(m.lcp_ms), dom_content_loaded_ms: round(m.dom_content_loaded_ms),
    load_event_ms: round(m.load_event_ms), map_ready_ms: round(m.map_ready_ms),
    transfer_bytes: snap.transfer_bytes, transfer_mb: snap.transfer_mb, request_count: snap.request_count, top10: snap.top10,
    longtask_count_before_map_ready: lt.length, longtask_sum_ms: round(lt.reduce((s, t) => s + t.dur, 0), 0),
    longtasks: lt.map(t => ({ start_ms: round(t.start), dur_ms: round(t.dur) })),
    tbt_fcp_to_map_ready_ms: round(tbtWindow, 0), tbt_navigation_to_map_ready_ms: round(tbtAll, 0),
    ...heap, heap_measured_after: 'load',
  };
}

async function interact(page) {
  const box = await page.locator('[data-testid="floor-map"] canvas').boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  const result = {};
  // Drag pan with the mouse for 5 s.
  await page.mouse.move(cx, cy);
  await page.evaluate(() => window.__startRec(false));
  const w0 = await page.evaluate(() => performance.now());
  const end = Date.now() + 5000; let dir = 1; let x = cx;
  while (Date.now() < end) {
    await page.mouse.down();
    await page.mouse.move(cx + dir * 180, cy + dir * 30, { steps: 16 });
    await page.mouse.up();
    x = cx + dir * 180; dir = -dir;
  }
  const pan = await page.evaluate(() => window.__stopRec());
  const panLt = await page.evaluate(() => window.__perf.longtasks);
  result.pan = { ...frameStats(pan.times, panLt, w0, pan.t1), drag_steps_end_x: round(x, 0) };
  // Wheel zoom in/out for 5 s over the canvas.
  await page.evaluate(() => window.__startRec(false));
  const z0 = await page.evaluate(() => performance.now());
  const end2 = Date.now() + 5000; let k = 0;
  while (Date.now() < end2) { await page.mouse.move(cx, cy); await page.mouse.wheel(0, k % 2 ? 120 : -120); k++; await sleep(80); }
  const zoom = await page.evaluate(() => window.__stopRec());
  const zoomLt = await page.evaluate(() => window.__perf.longtasks);
  result.zoom = { ...frameStats(zoom.times, zoomLt, z0, zoom.t1), wheel_events: k };
  return result;
}

async function selectAndRoute(page, cdp, shotPrefix) {
  await page.getByRole('button', { name: 'Browse' }).first().click();
  const search = page.locator('#room-search');
  await search.click();
  const typeStart = await page.evaluate(() => performance.now());
  await search.pressSequentially(ROUTE_DEST_SEARCH, { delay: 60 });
  const firstResult = page.locator('[data-room-id]').first();
  await firstResult.waitFor();
  const searchResultMs = round((await page.evaluate(() => performance.now())) - typeStart, 0);
  await firstResult.click();
  const go = page.getByRole('button', { name: 'Go here' });
  await go.waitFor();
  const gb = await go.boundingBox();
  const tTap = await page.evaluate(() => performance.now());
  await page.mouse.click(gb.x + gb.width / 2, gb.y + gb.height / 2);
  await page.locator('.route-result.ok').waitFor({ state: 'visible' });
  const tRoute = await page.evaluate(() => { return performance.now(); });
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  return { tTap, tRoute, searchResultMs };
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

async function routeScenario(page, cdp, cond, shotPrefix) {
  // Recording starts before the tap so the playback window is never missed on fast routes.
  await page.evaluate(() => window.__startRec(true));
  const r = await selectAndRoute(page, cdp, null);
  const routeVisibleMs = r.tRoute - r.tTap;
  const finished = await waitPlaybackDone(page, 180000);
  const rec = await page.evaluate(() => window.__stopRec());
  const lt = await page.evaluate(() => window.__perf.longtasks);
  const win = playbackWindow(rec.samples);
  const stats = statsOrNull(rec, lt, win);
  const playbackMs = win ? round(win.t1 - win.t0, 0) : null;
  if (shotPrefix) await page.screenshot({ path: path.join(SCREEN_DIR, `${shotPrefix}-route-complete.png`) });
  const heap = await heapMb(cdp);
  return {
    search_to_result_ms: r.searchResultMs,
    tap_to_route_visible_ms: round(routeVisibleMs, 0),
    playback_completed: finished,
    playback_duration_ms: playbackMs,
    playback_fps_avg: stats.fps_avg, playback_fps_p5: stats.fps_p5, playback_fps_min: stats.fps_min,
    playback_frames: stats.frames, playback_frames_over_50ms: stats.frames_over_50ms,
    playback_longtask_count: stats.longtasks_count, playback_longtask_sum_ms: stats.longtasks_sum_ms,
    heap_measured_after: 'route', ...heap,
  };
}

async function crossScenario(page, cdp, shotPrefix) {
  await selectAndRoute(page, cdp, null);
  await waitPlaybackDone(page, 180000);
  await page.getByRole('button', { name: 'Navigate' }).first().click();
  const startVal = await page.$$eval('#start-room option', os => os.find(o => new RegExp('First Floor').test(o.textContent))?.value);
  if (!startVal) throw new Error('no First Floor start option in start-room select');
  await page.selectOption('#start-room', startVal);
  const dialog = page.locator('[data-testid="transition-choice-dialog"]');
  await dialog.waitFor();
  // Option buttons are transition-choice-elevator (Lift) and transition-choice-escalator; the dialog container shares the prefix, so exclude it.
  const options = (await page.$$eval('[data-testid^="transition-choice-"]', bs => bs.map(b => b.dataset.testid))).filter(id => id !== 'transition-choice-dialog');
  const pickTestId = options.includes('transition-choice-elevator') ? 'transition-choice-elevator' : options[0];
  const pick = page.locator(`[data-testid="${pickTestId}"]`);
  const pb = await pick.boundingBox();
  await page.evaluate(() => window.__startRec(true));
  const tChoice = await page.evaluate(() => performance.now());
  await page.mouse.click(pb.x + pb.width / 2, pb.y + pb.height / 2);
  await page.locator('.route-result.ok').waitFor({ state: 'visible' });
  const tRoute = await page.evaluate(() => performance.now());
  const finished = await waitPlaybackDone(page, 240000);
  const rec = await page.evaluate(() => window.__stopRec());
  const lt = await page.evaluate(() => window.__perf.longtasks);
  const win = playbackWindow(rec.samples, tChoice);
  const stats = statsOrNull(rec, lt, win);
  const crossPlaybackMs = win ? round(win.t1 - win.t0, 0) : null;
  // Transition analysis from per-frame samples.
  const after = rec.samples.filter(s => s.t >= tChoice);
  // Floor switch: first sample showing GF after the view has been on floor 01 (origin floor).
  let seen01 = false; let switchSample = null;
  for (const s of after) { if (s.f === '01') seen01 = true; else if (s.f === 'GF' && seen01) { switchSample = s; break; } }
  const floorSwitchMs = switchSample ? round(switchSample.t - tChoice, 0) : null;
  const trSamples = after.filter(s => s.tr);
  const trStart = trSamples[0]?.t ?? null, trEnd = trSamples.at(-1)?.t ?? null;
  const trWindow = trStart != null ? frameStats(rec.times, lt, trStart, trEnd) : null;
  const switchWindow = switchSample ? frameStats(rec.times, lt, switchSample.t - 500, switchSample.t + 1500) : null;
  if (shotPrefix) await page.screenshot({ path: path.join(SCREEN_DIR, `${shotPrefix}-cross-floor-complete.png`) });
  const heap = await heapMb(cdp);
  return {
    transition_options: options,
    transition_chosen: pickTestId,
    choice_to_route_visible_ms: round(tRoute - tChoice, 0),
    playback_completed: finished,
    playback_duration_ms: crossPlaybackMs,
    floor_switch_latency_ms: floorSwitchMs,
    transition_status_visible_ms: trStart != null ? round(trEnd - trStart, 0) : null,
    transition_status_text: trSamples[0]?.tr ?? null,
    transition_fps_avg: trWindow?.fps_avg ?? null, transition_fps_p5: trWindow?.fps_p5 ?? null, transition_fps_min: trWindow?.fps_min ?? null,
    floor_switch_window_fps_avg: switchWindow?.fps_avg ?? null, floor_switch_window_fps_min: switchWindow?.fps_min ?? null,
    floor_switch_window_longtask_sum_ms: switchWindow?.longtasks_sum_ms ?? null,
    playback_fps_avg: stats.fps_avg, playback_fps_p5: stats.fps_p5, playback_fps_min: stats.fps_min,
    playback_frames_over_50ms: stats.frames_over_50ms, playback_longtask_count: stats.longtasks_count, playback_longtask_sum_ms: stats.longtasks_sum_ms,
    heap_measured_after: 'cross-floor', ...heap,
  };
}

// Runs one full pass of a condition. Scenarios: cold + interact + route on page A; cross on page B.
async function runOnce(browser, cond, runIndex, withScenarios) {
  const out = { run: runIndex + 1 };
  const tag = `${cond.name}-run${runIndex + 1}`;
  const a = await openPage(browser, cond);
  try {
    out.cold = await coldLoad(a.page, a.cdp, a.net, runIndex === 0 ? `${cond.name}-map-loaded.png` : null);
    if (withScenarios.includes('interact')) out.interact = await interact(a.page);
    if (withScenarios.includes('route')) out.route = await routeScenario(a.page, a.cdp, cond, runIndex === 0 ? cond.name : null);
  } catch (e) { out.error_page_a = String(e.message ?? e).split('\n')[0]; }
  await a.context.close();
  if (withScenarios.includes('cross')) {
    const b = await openPage(browser, cond);
    try {
      await b.page.goto(URL_UNDER_TEST, { waitUntil: 'load', timeout: 300000 });
      await b.page.waitForFunction(() => window.__perf.mapReady !== null, null, { timeout: 300000, polling: 100 });
      out.cross = await crossScenario(b.page, b.cdp, runIndex === 0 ? cond.name : null);
    } catch (e) { out.error_cross = String(e.message ?? e).split('\n')[0]; }
    await b.context.close();
  }
  console.log(`[${tag}] done`, JSON.stringify({ cold: out.cold && { fcp: out.cold.fcp_ms, map: out.cold.map_ready_ms }, route: out.route && out.route.tap_to_route_visible_ms, cross: out.cross && out.cross.choice_to_route_visible_ms, errors: [out.error_page_a, out.error_cross].filter(Boolean) }));
  return out;
}

function flattenNumbers(obj, prefix = '', acc = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'number') acc[key] = v;
    else if (v && typeof v === 'object' && !Array.isArray(v)) flattenNumbers(v, key, acc);
  }
  return acc;
}

function medianRuns(runs) {
  const flats = runs.map(r => flattenNumbers(r));
  const keys = [...new Set(flats.flatMap(f => Object.keys(f)))];
  const med = {};
  for (const k of keys) med[k] = round(median(flats.map(f => f[k]).filter(v => v !== undefined)), 2);
  return med;
}

function bundleSizes() {
  const files = readdirSync(NEXT_CHUNKS).filter(f => f.endsWith('.js'));
  const rows = files.map(f => {
    const buf = readFileSync(path.join(NEXT_CHUNKS, f));
    return { file: f, raw_bytes: buf.length, gzip_bytes: gzipSync(buf).length };
  }).sort((a, b) => b.raw_bytes - a.raw_bytes);
  return { gzip_level: 'zlib default (6)', total_raw_bytes: rows.reduce((s, r) => s + r.raw_bytes, 0), total_gzip_bytes: rows.reduce((s, r) => s + r.gzip_bytes, 0), chunks: rows };
}

function markdown(doc) {
  const L = [];
  const h = doc.meta;
  L.push('# Baseline measurement (2026-12-12)', '');
  L.push(`- URL: ${h.url}`, `- Build: ${h.build}`, `- Browser: ${h.browser}`, `- Node ${h.node}, Playwright ${h.playwright}`);
  L.push(`- Plans: ${h.conditions.map(c => `${c.name} (${c.viewport} DPR ${c.dpr}, ${c.throttled ? '6x CPU' : 'no CPU throttle'}, localhost with no network throttle, cache off, runs ${c.runs})`).join('; ')}`);
  L.push('- Metric medians across runs. Unthrottled and 4K rows have one run each, so the value is that run.', '');
  L.push('## Medians', '', '| Metric | ' + doc.conditions.map(c => c.name).join(' | ') + ' |', '|---|' + doc.conditions.map(() => '---:').join('|') + '|');
  const keys = [...new Set(doc.conditions.flatMap(c => Object.keys(c.median)))].sort();
  for (const k of keys) L.push(`| ${k} | ` + doc.conditions.map(c => (c.median[k] ?? 'not measured')).join(' | ') + ' |');
  L.push('', '## Errors and unmeasured scenarios', '');
  for (const c of doc.conditions) for (const r of c.runs) {
    const errs = [r.error_page_a, r.error_cross].filter(Boolean);
    if (errs.length) L.push(`- ${c.name} run ${r.run}: ${errs.join(' / ')}`);
  }
  if (doc.conditions.every(c => c.runs.every(r => !r.error_page_a && !r.error_cross))) L.push('- none');
  L.push('', '## Top 10 resources by transfer size (cold load, first run of each condition)', '');
  for (const c of doc.conditions) {
    L.push(`### ${c.name}`, '', '| # | URL | type | bytes |', '|---|---|---|---:|');
    (c.runs[0]?.cold?.top10 ?? []).forEach((r, i) => L.push(`| ${i + 1} | ${r.url} | ${r.type} | ${r.bytes} |`));
    L.push('');
  }
  if (doc.bundles) {
    L.push('## JS bundles (apps/web/.next/static/chunks, chunks over 30 KB)', '', `Total raw ${doc.bundles.total_raw_bytes} bytes, total gzip ${doc.bundles.total_gzip_bytes} bytes (${doc.bundles.gzip_level}).`, '', '| File | raw bytes | gzip bytes |', '|---|---:|---:|');
    doc.bundles.chunks.filter(c => c.raw_bytes > 30 * 1024).forEach(c => L.push(`| ${c.file} | ${c.raw_bytes} | ${c.gzip_bytes} |`));
    L.push('');
  }
  if (existsSafe(path.join(OUT_DIR, 'trace-summary.md'))) L.push(readFileSync(path.join(OUT_DIR, 'trace-summary.md'), 'utf8'));
  return L.join('\n') + '\n';
}
function existsSafe(p) { try { statSync(p); return true; } catch { return false; } }

async function main() {
  if (PLAN === 'report') {
    const doc = JSON.parse(readFileSync(path.join(OUT_DIR, 'baseline.json'), 'utf8'));
    writeFileSync(path.join(OUT_DIR, 'baseline.md'), markdown(doc));
    console.log('rewrote baseline.md');
    return;
  }
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const meta = { url: URL_UNDER_TEST, build: readFileSync(path.join(REPO, 'apps/web/.next/BUILD_ID'), 'utf8').trim(), browser: browser.version(), node: process.version, playwright: '1.63.0', date: new Date().toISOString(), plan: PLAN, conditions: [] };
  if (PLAN === 'trace') {
    const cond = { name: 'trace-throttled', viewport: VIEWPORT, dpr: DPR, throttled: true };
    const a = await openPage(browser, cond);
    await a.page.goto(URL_UNDER_TEST, { waitUntil: 'load', timeout: 300000 });
    await a.page.waitForFunction(() => window.__perf.mapReady !== null, null, { timeout: 300000, polling: 100 });
    const cats = 'devtools.timeline,disabled-by-default-devtools.timeline,disabled-by-default-devtools.timeline.frame,disabled-by-default-devtools.timeline.stack,disabled-by-default-v8.cpu_profiler,v8.execute,blink,blink.user_timing,loading,gpu,viz,toplevel';
    const complete = new Promise(res => a.cdp.once('Tracing.tracingComplete', res));
    await a.cdp.send('Tracing.start', { transferMode: 'ReturnAsStream', traceConfig: { recordMode: 'recordAsMuchAsPossible', includedCategories: cats.split(',') } });
    const r = await routeScenario(a.page, a.cdp, cond, null);
    await a.cdp.send('Tracing.end');
    const { stream } = await complete;
    let data = '';
    for (;;) { const chunk = await a.cdp.send('IO.read', { handle: stream }); data += chunk.base64Encoded ? Buffer.from(chunk.data, 'base64').toString('utf8') : chunk.data; if (chunk.eof) break; }
    await a.cdp.send('IO.close', { handle: stream });
    writeFileSync(path.join(OUT_DIR, 'trace-route.json'), data);
    writeFileSync(path.join(OUT_DIR, 'trace-route-run-metrics.json'), JSON.stringify({ traced_run: r, note: 'Measured while tracing is on; overhead inflates timings. Not part of medians.' }, null, 2));
    console.log('trace written', data.length, 'bytes', JSON.stringify(r));
    await browser.close();
    return;
  }
  const conditions = [
    { name: 'throttled-1920x1080', viewport: VIEWPORT, dpr: DPR, throttled: true, runs: RUNS, scenarios: ['interact', 'route', 'cross'] },
    { name: 'unthrottled-1920x1080', viewport: VIEWPORT, dpr: DPR, throttled: false, runs: 1, scenarios: ['interact', 'route', 'cross'] },
    { name: 'throttled-4k-3840x2160', viewport: VIEWPORT_4K, dpr: 1, throttled: true, runs: 1, scenarios: ['route'] },
  ];
  const selected = args.only ? conditions.filter(c => c.name.includes(args.only)) : conditions;
  for (const cond of selected) {
    meta.conditions.push({ name: cond.name, viewport: cond.viewport, dpr: cond.dpr, throttled: cond.throttled, runs: cond.runs });
    const runs = [];
    for (let i = 0; i < cond.runs; i++) runs.push(await runOnce(browser, cond, i, cond.scenarios));
    cond.result = { name: cond.name, viewport: cond.viewport, dpr: cond.dpr, throttled: cond.throttled, runs, median: medianRuns(runs) };
  }
  await browser.close();
  const doc = { meta, conditions: selected.map(c => c.result), bundles: bundleSizes() };
  writeFileSync(path.join(OUT_DIR, 'baseline.json'), JSON.stringify(doc, null, 2));
  writeFileSync(path.join(OUT_DIR, 'baseline.md'), markdown(doc));
  console.log('wrote baseline.json and baseline.md');
}

main().catch(e => { console.error('FATAL', e); process.exit(1); });
