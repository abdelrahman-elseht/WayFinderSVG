// Prototype: fetch+JSON.parse in a Web Worker, result posted back (structured clone). Compares main-thread long tasks with the in-page parse. 6x CPU.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const base = process.argv[2] ?? 'http://127.0.0.1:3926'; const RUNS = Number(process.argv[3] ?? 5);
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } }); const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p);
await p.goto(base + '/'); await p.waitForSelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas', { timeout: 120000 }); await p.waitForTimeout(3000);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
const out = {};
for (const floor of ['GF', '01', '02']) {
  out[floor] = [];
  for (let i = 0; i < RUNS; i++) out[floor].push(await p.evaluate(async url => {
    const long = []; const po = new PerformanceObserver(l => l.getEntries().forEach(e => long.push(Math.round(e.duration)))); po.observe({ type: 'longtask' });
    const src = `onmessage = async e => { const r = await fetch(e.data, { cache: 'no-store' }); const j = await r.json(); postMessage(j); };`;
    const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    const t0 = performance.now();
    const got = await new Promise(res => { w.onmessage = e => res({ at: performance.now(), ok: !!e.data.bundle }); w.postMessage(new URL(url, location.href).href); });
    const recv = performance.now() - got.at;
    await new Promise(r => setTimeout(r, 300)); po.disconnect(); w.terminate();
    return { total_ms: Math.round(got.at - t0), long_tasks_ms: long, ok: got.ok };
  }, `${base}/api/navigation/${floor}`));
}
await b.close(); writeFileSync('json-parse-worker.json', JSON.stringify(out, null, 1));
for (const f in out) console.log(f, JSON.stringify(out[f].map(r => [r.total_ms, r.long_tasks_ms])));
