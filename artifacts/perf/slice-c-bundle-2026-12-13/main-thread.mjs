// Main-thread cost at load (6x CPU, 1920x1080, cache off): script evaluate/compile from a Chrome trace, long tasks, JS loaded, map ready.
// Usage: node main-thread.mjs <url> <label> [runs=3] [out.json]
import { chromium } from 'playwright';
import { writeFileSync, existsSync, readFileSync } from 'node:fs';
const [url, label, runsArg, outArg] = process.argv.slice(2);
const RUNS = Number(runsArg ?? 3); const OUT = outArg ?? 'main-thread.json';
const median = xs => { const v = [...xs].sort((a, b) => a - b); const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
const round = v => Math.round(v * 10) / 10;
async function once(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await page.addInitScript(() => {
    const P = window.__p = { long: [], ready: null };
    new PerformanceObserver(l => l.getEntries().forEach(e => P.long.push({ s: e.startTime, d: e.duration }))).observe({ type: 'longtask', buffered: true });
    const mo = new MutationObserver(() => { if (document.querySelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas')) { P.ready = performance.now(); mo.disconnect(); } });
    mo.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-drawing-ready'] });
  });
  const cats = process.env.CATS ?? 'devtools.timeline,v8,disabled-by-default-v8.compile';
  if (!process.env.NOTRACE) await cdp.send('Tracing.start', { transferMode: 'ReturnAsStream', traceConfig: { recordMode: 'recordAsMuchAsPossible', includedCategories: cats.split(',') } });
  const t0 = Date.now();
  await page.goto(url, { waitUntil: 'commit' });
  await page.waitForFunction(() => window.__p && window.__p.ready != null, null, { timeout: 60000, polling: 200 }).catch(async e => { console.log('state', await page.evaluate(() => JSON.stringify(window.__p) + document.readyState + document.querySelectorAll('canvas').length).catch(x => String(x))); throw e; });
  const done = new Promise(r => cdp.on('Tracing.tracingComplete', r));
  await cdp.send('Tracing.end'); const { stream } = await done; let data = '';
  for (;;) { const c = await cdp.send('IO.read', { handle: stream }); data += c.data; if (c.eof) break; }
  const p = await page.evaluate(() => ({ ...window.__p, res: performance.getEntriesByType('resource').filter(e => e.name.includes('/_next/static/') && e.name.endsWith('.js')).map(e => [e.name.split('/').pop(), e.decodedBodySize]) , nav: performance.getEntriesByType('navigation')[0].responseStart }));
  const ev = (JSON.parse(data).traceEvents ?? JSON.parse(data));
  const tn = new Map(); for (const e of ev) if (e.ph === 'M' && e.name === 'thread_name') tn.set(e.pid + ':' + e.tid, e.args.name);
  const main = ev.filter(e => tn.get(e.pid + ':' + e.tid) === 'CrRendererMain');
  const sum = names => main.filter(e => names.includes(e.name) && e.ph === 'X' && e.dur).reduce((a, e) => a + e.dur, 0) / 1000;
  const r = {
    map_ready_ms: round(p.ready), evaluate_script_ms: round(sum(['EvaluateScript'])), v8_compile_ms: round(sum(['v8.compile', 'V8.CompileCode', 'v8.compileModule'])),
    function_call_ms: round(sum(['FunctionCall'])),
    long_tasks: p.long.filter(l => l.s < p.ready).length, long_task_sum_ms: round(p.long.filter(l => l.s < p.ready).reduce((a, l) => a + l.d, 0)),
    long_task_max_ms: round(Math.max(0, ...p.long.filter(l => l.s < p.ready).map(l => l.d))),
    js_files: p.res.length, js_decoded_kb: round(p.res.reduce((a, r) => a + r[1], 0) / 1024), js_files_list: p.res,
  };
  await ctx.close(); return r;
}
const browser = await chromium.launch();
const runs = []; for (let i = 0; i < RUNS; i++) { runs.push(await once(browser)); console.log(label, i, JSON.stringify({ ...runs.at(-1), js_files_list: undefined })); }
await browser.close();
const keys = Object.keys(runs[0]).filter(k => typeof runs[0][k] === 'number');
const med = Object.fromEntries(keys.map(k => [k, round(median(runs.map(r => r[k])))]));
const all = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
all[label] = { median: med, runs }; writeFileSync(OUT, JSON.stringify(all, null, 1)); console.log(label, 'median', JSON.stringify(med));
