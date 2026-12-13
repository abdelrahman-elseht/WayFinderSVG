// Slice B measurement: React commits, rAF fps, floor switch time, master.svg requests (dev server, CPU throttle 6x, 1920x1080).
// Usage: node measure.mjs --url http://127.0.0.1:3922/ --out before.json [--rate 6] [--runs 1]
import { chromium } from 'playwright';
import fs from 'node:fs';

const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[i + 1]]] : a), []));
const URL_ = args.url ?? 'http://127.0.0.1:3922/';
const OUT = args.out ?? 'measure.json';
const RATE = Number(args.rate ?? 6);
const RUNS = Number(args.runs ?? 1);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const round = (v, d = 1) => (v == null ? null : Math.round(v * 10 ** d) / 10 ** d);
const median = xs => { const s = xs.filter(x => x != null).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };

function initPage() {
  window.__c = { commits: [], total: 0, kinds: {} };
  const renderers = new Map();
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true, isDisabled: false, renderers,
    inject(r) { const id = renderers.size + 1; renderers.set(id, r); return id; },
    onCommitFiberRoot(_id, root) {
      const kind = root?.containerInfo?.nodeName ?? 'unknown';
      window.__c.total++; window.__c.kinds[kind] = (window.__c.kinds[kind] ?? 0) + 1;
      window.__c.commits.push([performance.now(), kind]);
    },
    onPostCommitFiberRoot() {}, onCommitFiberUnmount() {}, checkDCE() {},
  };
  window.__rec = { on: false, t: [] };
  const loop = now => { if (window.__rec.on) window.__rec.t.push(now); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  window.__start = () => { window.__rec.t = []; window.__rec.on = true; window.__c.commits.length = 0; window.__c.mark = performance.now(); };
  window.__stop = () => { window.__rec.on = false; return { frames: window.__rec.t, commits: window.__c.commits.slice(), start: window.__c.mark, end: performance.now() }; };
}

async function open(browser, svgLog) {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  page.setDefaultTimeout(240000);
  await page.addInitScript(initPage);
  page.on('request', r => { if (/master\.svg/.test(r.url())) svgLog.push(r.url()); if (/master\.raster/.test(r.url())) (svgLog.raster ??= []).push(r.url()); });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  return { context, page, cdp };
}

async function mapReady(page) {
  await page.waitForFunction(() => document.querySelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas'));
}

async function selectAndRoute(page) {
  await page.getByRole('button', { name: 'Browse' }).first().click();
  const search = page.locator('#room-search');
  await search.click();
  await search.pressSequentially('Audit', { delay: 40 });
  const first = page.locator('[data-room-id]').first();
  await first.waitFor();
  await first.click();
  const go = page.getByRole('button', { name: 'Go here' });
  await go.waitFor();
  const b = await go.boundingBox();
  await page.evaluate(() => window.__start());
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await page.locator('.route-result.ok').waitFor({ state: 'visible' });
}

async function playbackDone(page) {
  const deadline = Date.now() + 240000;
  while (Date.now() < deadline) {
    const s = await page.evaluate(() => ({ p: document.querySelector('progress.playback-progress')?.value ?? null, done: document.querySelector('[data-testid="playback-toggle"]')?.disabled ?? null }));
    if ((s.p !== null && s.p >= 1) || s.done === true) return true;
    await sleep(200);
  }
  return false;
}

function stats(rec) {
  const { frames, commits } = rec;
  if (frames.length < 2) return { frames: frames.length };
  const t0 = frames[0], t1 = frames.at(-1);
  const dur = t1 - t0;
  const inWin = commits.filter(([t]) => t >= t0 && t <= t1);
  const first5 = inWin.filter(([t]) => t - t0 <= 5000);
  const win5 = Math.min(5000, dur);
  const byKind = {};
  for (const [, k] of inWin) byKind[k] = (byKind[k] ?? 0) + 1;
  return {
    window_ms: round(dur, 0), frames: frames.length, fps_avg: round((frames.length - 1) / (dur / 1000)),
    top_frame_gaps_ms: frames.slice(1).map((t, i) => [round(t - frames[i], 0), round(frames[i] - t0, 0)]).sort((a, b) => b[0] - a[0]).slice(0, 5),
    commits_total: inWin.length, commits_by_root: byKind,
    commits_first_5s: first5.length, commits_per_100ms: round(first5.length / (win5 / 100), 2),
  };
}

async function oneRun() {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
  const out = {};
  // warm-up: compile dev routes
  { const w = await open(browser, []); await w.page.goto(URL_, { waitUntil: 'load' }); await mapReady(w.page); await w.context.close(); }

  const ONLY = args.only;
  // cold load + svg requests
  if (!ONLY || ONLY === 'switch') {
    const svg = []; const { page, cdp, context } = await open(browser, svg);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
    const t = Date.now();
    await page.goto(URL_, { waitUntil: 'load' });
    await mapReady(page);
    out.cold = { map_ready_ms: Date.now() - t, master_svg_requests: svg.length, master_svg_urls: [...svg], raster_requests_cold: (svg.raster ?? []).length, raster_urls_cold: [...(svg.raster ?? [])] };
    // floor switch: 1st (cold) -> GF -> 01 again (cached)
    const sw = {};
    for (const [name, id] of [['gf_to_01_first', '01'], ['01_to_gf', 'GF'], ['gf_to_01_second', '01'], ['01_to_gf_second', 'GF']]) {
      await sleep(600);
      const t0 = await page.evaluate(() => performance.now());
      await page.evaluate(() => { window.__start(); });
      await page.selectOption('[data-testid="floor-select"]', id);
      await page.waitForFunction(i => document.querySelector('[data-testid="floor-select"]')?.value === i && document.querySelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas'), id);
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      const t1 = await page.evaluate(() => performance.now());
      const rec = await page.evaluate(() => window.__stop());
      sw[name] = { ms: round(t1 - t0, 0), commits: rec.commits.length };
    }
    out.floor_switch = sw;
    out.raster_requests_after_switches = [...(svg.raster ?? [])];
    await context.close();
  }

  // same-floor playback
  if (!ONLY || ONLY === 'same') {
    const { page, cdp, context } = await open(browser, []);
    await page.goto(URL_, { waitUntil: 'load' }); await mapReady(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
    await selectAndRoute(page);
    const done = await playbackDone(page);
    const rec = await page.evaluate(() => window.__stop());
    out.same_floor = { completed: done, ...stats(rec) };
    await context.close();
  }

  // cross-floor playback
  if (!ONLY || ONLY === 'cross') {
    const { page, cdp, context } = await open(browser, []);
    await page.goto(URL_, { waitUntil: 'load' }); await mapReady(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
    await selectAndRoute(page);
    await playbackDone(page);
    await page.getByRole('button', { name: 'Navigate' }).first().click();
    const startVal = await page.$$eval('#start-room option', os => os.find(o => /First Floor/.test(o.textContent))?.value);
    await page.selectOption('#start-room', startVal);
    const dialog = page.locator('[data-testid="transition-choice-dialog"]');
    await dialog.waitFor();
    const options = (await page.$$eval('[data-testid^="transition-choice-"]', bs => bs.map(b => b.dataset.testid))).filter(id => id !== 'transition-choice-dialog');
    const pick = page.locator(`[data-testid="${options.includes('transition-choice-elevator') ? 'transition-choice-elevator' : options[0]}"]`);
    const pb = await pick.boundingBox();
    await page.evaluate(() => window.__start());
    await page.mouse.click(pb.x + pb.width / 2, pb.y + pb.height / 2);
    await page.locator('.route-result.ok').waitFor({ state: 'visible' });
    const routeShownAt = await page.evaluate(() => performance.now());
    const done = await playbackDone(page);
    const rec = await page.evaluate(() => window.__stop());
    out.route_ready_ms_after_click = round(routeShownAt - rec.start, 0);
    out.cross_floor_playback_only = stats({ frames: rec.frames.filter(t => t >= routeShownAt), commits: rec.commits });
    out.cross_floor = { completed: done, ...stats(rec) };
    await context.close();
  }
  await browser.close();
  return out;
}

const runs = [];
for (let i = 0; i < RUNS; i++) { runs.push(await oneRun()); console.log(JSON.stringify(runs.at(-1))); }
if (args.only) { fs.writeFileSync(OUT, JSON.stringify(runs, null, 2)); process.exit(0); }
const summary = {
  url: URL_, rate: RATE, viewport: '1920x1080', runs,
  median: {
    same_floor_fps: median(runs.map(r => r.same_floor.fps_avg)), cross_floor_fps: median(runs.map(r => r.cross_floor.fps_avg)), cross_floor_playback_only_fps: median(runs.map(r => r.cross_floor_playback_only.fps_avg)),
    same_floor_commits_per_100ms: median(runs.map(r => r.same_floor.commits_per_100ms)),
    floor_switch_first_ms: median(runs.map(r => r.floor_switch.gf_to_01_first.ms)),
    floor_switch_revisit_ms: median(runs.map(r => r.floor_switch.gf_to_01_second.ms)),
    master_svg_requests: median(runs.map(r => r.cold.master_svg_requests)),
  },
};
fs.writeFileSync(OUT, JSON.stringify(summary, null, 2));
console.log('MEDIAN', JSON.stringify(summary.median));
