// Owns: standalone decode-cost benchmark (no Next build): old SVG path (load + drawImage 2048x1024 + backing copy)
// vs raster path (fetch + createImageBitmap), under 6x CDP CPU throttle at 1920x1080, median of N runs plus main-thread long tasks.
// Does not own: the app loader (apps/web/components/FloorMap.tsx) or the generator. Serves apps/web/public from a local port; writes JSON only.
// Usage: node scripts/perf/map-raster/decode-bench.mjs <out.json> [runs=5] [throttle=6]
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as M from '../../integration/map-raster.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const publicDir = path.join(root, 'apps/web/public');
const out = path.resolve(process.argv[2] ?? path.join(root, 'artifacts/perf/map-raster-2026-12-12/decode-bench.json'));
const runs = Number(process.argv[3] ?? 5), throttle = Number(process.argv[4] ?? 6);
const types = { '.svg': 'image/svg+xml', '.avif': 'image/avif', '.html': 'text/html' };

const server = createServer((request, response) => {
  const url = new URL(request.url, 'http://x');
  const file = path.join(publicDir, decodeURIComponent(url.pathname));
  if (url.pathname === '/bench') { response.setHeader('content-type', 'text/html'); response.end('<!doctype html><body style="margin:0"></body>'); return; }
  if (!file.startsWith(publicDir) || !existsSync(file)) { response.statusCode = 404; response.end(); return; }
  response.setHeader('content-type', types[path.extname(file)] ?? 'application/octet-stream');
  response.setHeader('cache-control', 'no-store');
  response.end(readFileSync(file));
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

// Runs in the page. Mirrors the previous FloorMap loader (ink canvas + backing copy) and the new raster loader.
const measure = async ({ mode, url, width, height, backing }) => {
  const longTasks = [];
  const observer = new PerformanceObserver(list => { for (const entry of list.getEntries()) longTasks.push(entry.duration); });
  observer.observe({ type: 'longtask', buffered: true });
  const start = performance.now();
  if (mode === 'svg') {
    const image = new Image();
    await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error('svg load failed')); image.src = url; });
    const make = () => { const c = document.createElement('canvas'); c.width = width; c.height = height; return c; };
    const ink = make(), back = make();
    const inkContext = ink.getContext('2d'), backContext = back.getContext('2d');
    inkContext.drawImage(image, 0, 0, width, height);
    backContext.fillStyle = backing; backContext.fillRect(0, 0, width, height); backContext.drawImage(ink, 0, 0);
    inkContext.getImageData(0, 0, 1, 1); backContext.getImageData(0, 0, 1, 1); // force the raster work to finish inside the timing
  } else {
    const response = await fetch(url);
    const bitmap = await createImageBitmap(await response.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    if (bitmap.width !== width) throw new Error(`unexpected raster width ${bitmap.width}`);
  }
  const elapsed = performance.now() - start;
  await new Promise(resolve => setTimeout(resolve, 150)); // let late long-task entries flush
  observer.disconnect();
  return { elapsed, longTaskCount: longTasks.length, longTaskTotal: longTasks.reduce((a, b) => a + b, 0), longTaskMax: Math.max(0, ...longTasks) };
};

const median = values => { const sorted = [...values].sort((a, b) => a - b); return sorted[Math.floor(sorted.length / 2)]; };
const browser = await (await M.loadChromium(root)).launch();
const manifest = M.readManifest(root);
const result = { throttle, runs, viewport: '1920x1080', browser: browser.version(), floors: {} };
try {
  for (const floor of ['GF', '01', '02']) {
    const entry = manifest[`B03/${floor}`];
    result.floors[floor] = {};
    for (const [mode, url] of [['svg', `/maps/B03/${floor}/master.svg`], ['raster', `${entry.url}?v=${entry.revision}`]]) {
      const samples = [];
      for (let run = 0; run < runs; run++) {
        const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
        const page = await context.newPage();
        const session = await context.newCDPSession(page);
        await page.goto(`${origin}/bench`);
        await session.send('Emulation.setCPUThrottlingRate', { rate: throttle });
        samples.push(await page.evaluate(measure, { mode, url: `${origin}${url}${url.includes('?') ? '&' : '?'}r=${run}`, width: 2048, height: 1024, backing: '#F5F9FA' }));
        await context.close();
      }
      result.floors[floor][mode] = {
        bytes: mode === 'svg' ? readFileSync(path.join(publicDir, url)).length : entry.bytes,
        medianMs: +median(samples.map(s => s.elapsed)).toFixed(1),
        medianLongTaskTotalMs: +median(samples.map(s => s.longTaskTotal)).toFixed(1),
        medianLongTaskCount: median(samples.map(s => s.longTaskCount)),
        maxLongTaskMs: +Math.max(...samples.map(s => s.longTaskMax)).toFixed(1),
        samples: samples.map(s => ({ ms: +s.elapsed.toFixed(1), longTasks: s.longTaskCount, longTaskMs: +s.longTaskTotal.toFixed(1), longTaskMax: +s.longTaskMax.toFixed(1) })),
      };
      console.log(floor, mode, JSON.stringify({ ...result.floors[floor][mode], samples: undefined }));
    }
  }
} finally {
  await browser.close();
  server.close();
}
writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
