// Owns: decode/raster timing for the zoom-options study: createImageBitmap on pre-fetched AVIF blobs (2048/3072/4096) and
// SVG drawn to a canvas at the size needed for max zoom, under 6x CDP CPU throttle, median of N fresh-page runs, plus long tasks.
// Fetch is excluded from the timed region for AVIF (the shipped loader's fetch is measured separately by the earlier bench).
// Does not own: the app loader or the repo bench. Reads apps/web/public and the scratch AVIFs; writes only into the evidence folder.
// Usage: node decode-bench.mjs [runs=5] [throttle=6]
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const evidence = path.resolve(here, '..');
const root = 'F:/projects/WaySvgOpt';
const publicDir = path.join(root, 'apps/web/public');
const M = await import(pathToFileURL(path.join(root, 'scripts/integration/map-raster.mjs')).href);
const runs = Number(process.argv[2] ?? 5), throttle = Number(process.argv[3] ?? 6);
const types = { '.svg': 'image/svg+xml', '.avif': 'image/avif', '.html': 'text/html' };

const server = createServer((request, response) => {
  const url = new URL(request.url, 'http://x');
  if (url.pathname === '/bench') { response.setHeader('content-type', 'text/html'); response.end('<!doctype html><body style="margin:0"></body>'); return; }
  let file;
  if (url.pathname.startsWith('/scratch/')) file = path.join(evidence, 'avif', path.basename(decodeURIComponent(url.pathname)));
  else file = path.join(publicDir, decodeURIComponent(url.pathname));
  if (!existsSync(file)) { response.statusCode = 404; response.end(); return; }
  response.setHeader('content-type', types[path.extname(file)] ?? 'application/octet-stream');
  response.setHeader('cache-control', 'no-store');
  response.end(readFileSync(file));
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

// Runs in the page. Blob is fetched before timing starts; only the decode (AVIF) or the SVG rasterisation (SVG) is timed.
const measure = async ({ mode, url, width, height }) => {
  const longTasks = [];
  const observer = new PerformanceObserver(list => { for (const entry of list.getEntries()) longTasks.push(entry.duration); });
  observer.observe({ type: 'longtask', buffered: false });
  let elapsed, parseMs = null, rasterMs = null;
  if (mode === 'avif') {
    const response = await fetch(url);
    const blob = await response.blob();
    const start = performance.now();
    const bitmap = await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    elapsed = performance.now() - start;
    if (bitmap.width !== width || bitmap.height !== height) throw new Error(`unexpected size ${bitmap.width}x${bitmap.height}`);
    bitmap.close();
  } else {
    const start = performance.now();
    const image = new Image();
    await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error('svg load failed')); image.src = url; });
    parseMs = performance.now() - start;
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d');
    const drawStart = performance.now();
    context.drawImage(image, 0, 0, width, height);
    context.getImageData(0, 0, 1, 1); // forces the raster to finish inside the timing
    rasterMs = performance.now() - drawStart;
    elapsed = performance.now() - start;
  }
  await new Promise(resolve => setTimeout(resolve, 200)); // let late long-task entries flush
  observer.disconnect();
  return { elapsed, parseMs, rasterMs, longTaskCount: longTasks.length, longTaskTotal: longTasks.reduce((a, b) => a + b, 0), longTaskMax: Math.max(0, ...longTasks) };
};

const median = values => { const sorted = [...values].sort((a, b) => a - b); return sorted[Math.floor(sorted.length / 2)]; };
const round = value => value === null ? null : +value.toFixed(1);

// Canvas size needed for max zoom (Z = 160 CSS px per world unit, 1 device px per CSS px): plane width in world units x 160.
const MAX_ZOOM = 160;
const viewBoxOf = floor => {
  return floor === 'GF' ? [650, 500, 3100, 1550] : [580, 315, 2910, 1585];
};
const sources = [];
const manifest = M.readManifest(root);
for (const floor of ['GF', '01']) {
  const shipped = manifest[`B03/${floor}`];
  sources.push({ floor, mode: 'avif', label: '2048 shipped', url: `/maps/B03/${floor}/master.raster.avif`, width: 2048, height: 1024, bytes: shipped.bytes });
  for (const width of [3072, 4096]) {
    const file = path.join(evidence, 'avif', `${floor}-${width}.avif`);
    if (!existsSync(file)) throw new Error(`missing ${file}`);
    sources.push({ floor, mode: 'avif', label: `${width} scratch`, url: `/scratch/${floor}-${width}.avif`, width, height: width / 2, bytes: readFileSync(file).length });
  }
  const [, , w] = viewBoxOf(floor);
  const svgWidth = Math.round(w / 100 * MAX_ZOOM), svgHeight = Math.round(w / 2 / 100 * MAX_ZOOM);
  sources.push({ floor, mode: 'svg', label: `SVG canvas ${svgWidth}x${svgHeight}`, url: `/maps/B03/${floor}/master.display.svg`, width: svgWidth, height: svgHeight, bytes: readFileSync(path.join(publicDir, `maps/B03/${floor}/master.display.svg`)).length });
}

const browser = await (await M.loadChromium(root)).launch();
const results = { throttle, runs, maxZoomCssPerUnit: MAX_ZOOM, browser: browser.version(), sources: [] };
try {
  for (const source of sources) {
    const samples = [];
    for (let run = 0; run < runs; run++) {
      const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
      const page = await context.newPage();
      const session = await context.newCDPSession(page);
      await page.goto(`${origin}/bench`);
      await session.send('Emulation.setCPUThrottlingRate', { rate: throttle });
      samples.push(await page.evaluate(measure, { mode: source.mode, url: `${origin}${source.url}?r=${run}`, width: source.width, height: source.height }));
      await context.close();
    }
    const entry = {
      floor: source.floor, label: source.label, mode: source.mode, width: source.width, height: source.height, bytes: source.bytes,
      textureMB: source.mode === 'avif' ? +(source.width * source.height * 4 / 1048576).toFixed(2) : null,
      medianMs: round(median(samples.map(s => s.elapsed))),
      medianParseMs: round(median(samples.map(s => s.parseMs ?? 0))),
      medianRasterMs: round(median(samples.map(s => s.rasterMs ?? 0))),
      medianLongTaskTotalMs: round(median(samples.map(s => s.longTaskTotal))),
      medianLongTaskCount: median(samples.map(s => s.longTaskCount)),
      samples: samples.map(s => ({ ms: round(s.elapsed), parseMs: round(s.parseMs), rasterMs: round(s.rasterMs), longTasks: s.longTaskCount, longTaskMs: round(s.longTaskTotal) })),
    };
    results.sources.push(entry);
    console.log(JSON.stringify({ ...entry, samples: undefined }));
  }
} finally {
  await browser.close();
  server.close();
}
const out = path.join(evidence, 'raw', 'decode-bench.json');
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(results, null, 2)}\n`);
console.log('wrote', out);
