// Does fetching/parsing /api/navigation/<floor> make a >50 ms long task? 6x CPU, 1920x1080, production build, page idle after map ready.
// Usage: node json-parse.mjs <baseUrl> [runs=5]
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const base = process.argv[2] ?? 'http://127.0.0.1:3926'; const RUNS = Number(process.argv[3] ?? 5);
const b = await chromium.launch(); const out = {};
const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } }); const p = await ctx.newPage();
const cdp = await ctx.newCDPSession(p);
await p.goto(base + '/'); await p.waitForSelector('[data-testid="floor-map"][data-drawing-ready="true"] canvas', { timeout: 120000 }); await p.waitForTimeout(3000);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
for (const floor of ['GF', '01', '02']) {
  out[floor] = [];
  for (let i = 0; i < RUNS; i++) {
    out[floor].push(await p.evaluate(async url => {
      const long = []; const po = new PerformanceObserver(l => l.getEntries().forEach(e => long.push(Math.round(e.duration)))); po.observe({ type: 'longtask' });
      const t0 = performance.now(); const res = await fetch(url, { cache: 'no-store' }); const text = await res.text(); const t1 = performance.now();
      const j0 = performance.now(); const parsed = JSON.parse(text); const j1 = performance.now();
      await new Promise(r => setTimeout(r, 300)); po.disconnect();
      return { bytes: text.length, fetch_ms: Math.round((t1 - t0) * 10) / 10, parse_ms: Math.round((j1 - j0) * 10) / 10, long_tasks_ms: long, ok: !!parsed.bundle };
    }, `${base}/api/navigation/${floor}`));
  }
}
await b.close();
writeFileSync('json-parse.json', JSON.stringify(out, null, 1));
for (const f in out) console.log(f, JSON.stringify(out[f].map(r => [r.parse_ms, r.long_tasks_ms])));
