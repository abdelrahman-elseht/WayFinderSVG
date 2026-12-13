import fs from 'node:fs';
const EV = 'F:/projects/WaySvgOpt/artifacts/perf/door-roof-survey-2026-12-13';
const widths = JSON.parse(fs.readFileSync('E:/tmp/waysvg/text-widths.json', 'utf8'));
const gf = JSON.parse(fs.readFileSync('E:/tmp/waysvg/gf-names.json', 'utf8'));
const byId = new Map(widths.names.map(n => [n.id, n]));
const BASE_FONT = 32;
// App camera (FloorMap.tsx Scene): zoom = min(W / (floorW * 1.13), H / (floorD * 1.26)) * zoomProp, world = map units / 100.
const VIEW = { width: 1496, height: 764 }; // assumed map canvas at 1920x1080 (directory 380 px, insets 22/22 and 115/110)
const floor = JSON.parse(fs.readFileSync('F:/projects/WaySvgOpt/data/buildings/B03/GF.json', 'utf8'));
const [vx, vy, vw, vh] = floor.floor.viewBox; const floorW = vw / 100, floorD = vh / 100;
const basePx = Math.min(VIEW.width / (floorW * 1.13), VIEW.height / (floorD * 1.26));
// Camera basis from CAMERA_OFFSET (5, 30, 22) looking at the origin.
const o = [5, 30, 22]; const on = Math.hypot(...o); const f = o.map(v => -v / on);
const r0 = [f[1] * 0 - f[2] * 1, f[2] * 0 - f[0] * 0, f[0] * 1 - f[1] * 0]; const rn = Math.hypot(...r0); const right = r0.map(v => v / rn);
const up = [right[1] * f[2] - right[2] * f[1], right[2] * f[0] - right[0] * f[2], right[0] * f[1] - right[1] * f[0]];
const elevationDeg = Math.asin(on ? o[1] / on : 0) * 180 / Math.PI;
const flat = Math.abs(-right[2] * up[0] + right[0] * up[2]); // screen-vertical factor of the in-plane text-up direction
const PAD_X = 4, PAD_Y = 2;
const center = [vx + vw / 2, vy + vh / 2];
function screenBox(poly, zoom) {
  const s = basePx * zoom;
  const xs = [], ys = [];
  for (const [x, y] of poly) {
    const wx = (x - center[0]) / 100, wz = (y - center[1]) / 100; // roof plane, y constant
    xs.push((wx * right[0] + wz * right[2]) * s); ys.push((wx * up[0] + wz * up[2]) * s);
  }
  return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}
const sizes = [11, 13.75]; // em on screen: 11 px = current kiosk map label font; 13.75 px = same glyph height vertically after 0.80 squash
const zooms = [1, 1.2 ** 2, 1.2 ** 4, 1.2 ** 6];
const fit = {};
for (const E of sizes) for (const zoom of zooms) {
  const key = `em${E}_zoom${zoom.toFixed(2)}`;
  const rows = { en: { full: 0, codeOnly: 0, none: 0 }, ar: { full: 0, codeOnly: 0, none: 0 } };
  const rowsRaised = { en: { full: 0, codeOnly: 0, none: 0 }, ar: { full: 0, codeOnly: 0, none: 0 } };
  const perBlock = [];
  for (const room of gf.filter(r => r.hasFootprint)) {
    const m = byId.get(room.id); const box = screenBox(room.poly, zoom);
    const raised = room.category !== 'circulation' || /^stairs?\b/i.test(m.en.text);
    const codeW = m.code32.width * E / BASE_FONT + 2 * PAD_X;
    const codeFits = codeW <= box.w && (E * flat + 2 * PAD_Y) <= box.h;
    const per = { id: room.id, code: room.code, raised, boxPx: [+box.w.toFixed(1), +box.h.toFixed(1)], codeFits };
    for (const lang of ['en', 'ar']) {
      const textW = m[lang].width * E / BASE_FONT + 2 * PAD_X;
      const full = textW <= box.w && (E * flat + 2 * PAD_Y) <= box.h;
      const status = full ? 'full' : codeFits ? 'codeOnly' : 'none';
      rows[lang][status === 'full' ? 'full' : status === 'codeOnly' ? 'codeOnly' : 'none']++;
      if (raised) rowsRaised[lang][status === 'full' ? 'full' : status === 'codeOnly' ? 'codeOnly' : 'none']++;
      per[lang] = { textPx: +(textW - 2 * PAD_X).toFixed(1), status };
    }
    perBlock.push(per);
  }
  fit[key] = { emPx: E, zoom: +zoom.toFixed(3), basePxPerWorldUnit: +(basePx * zoom).toFixed(2), counts: rows, countsRaisedBlocksOnly: rowsRaised, blocks: perBlock };
}
// Atlas sizing: every GF name in both languages plus every room code, shelf-packed.
function pack(entries, width, rowH) {
  let x = 0, rows = 1;
  for (const w of entries) { if (x + w > width) { rows++; x = 0; } x += w; }
  return { width, height: rows * rowH, rows };
}
const allNames = widths.names.flatMap(n => [n.en.width, n.ar.width, n.code32.width]);
const blockNames = widths.names.filter(n => gf.find(g => g.id === n.id)?.hasFootprint).flatMap(n => [n.en.width, n.ar.width, n.code32.width]);
const atlas = {};
for (const [label, fontPx, scale] of [['atlas32px', 32, 1], ['atlas48px', 48, 1.5]]) {
  const rowH = Math.ceil(fontPx * 1.3) + 4;
  for (const [set, list] of [['allGfRooms54', allNames], ['gfBlocks45', blockNames]]) {
    const scaled = list.map(w => Math.ceil(w * scale) + 2 * 4);
    const options = [1024, 2048].map(width => pack(scaled, width, rowH));
    const pow2 = (v) => 2 ** Math.ceil(Math.log2(v));
    const best = options.map(o => ({ ...o, pow2: `${o.width}x${pow2(o.height)}` }));
    atlas[`${label}_${set}`] = { fontPx, rowHeightPx: rowH, entries: scaled.length, options: best };
  }
}
const longest = widths.names.map(n => ({ code: n.code, en: n.en.width, ar: n.ar.width })).sort((a, b) => b.en - a.en).slice(0, 5);
const out = {
  generatedFrom: ['artifacts/perf/door-roof-survey-2026-12-13/prototype/index.html via Playwright (Chromium HeadlessChrome 153, Windows, Segoe UI)', 'data/buildings/B03/GF.json footprints (room.polygon, else room.displayFootprint.polygon)'],
  assumptions: {
    readablePx: 'em of 11 px on screen = current kiosk map label font (kiosk.css .map-label 11px); 13.75 px alternative = glyph height matching 11 px after vertical squash',
    canvas: `${VIEW.width}x${VIEW.height} CSS px at 1920x1080 (directory 380 px, map-canvas insets 22/22 and top 115 / bottom 110); DPR 1`,
    fitTest: 'footprint screen bounding box (projected polygon vertices), not the inscribed area; padding 4 px x, 2 px y; text box height = em x flat factor',
    camera: { offset: o, elevationDeg: +elevationDeg.toFixed(2), flatFactor: +flat.toFixed(4), basePxPerWorldUnit: +basePx.toFixed(3), basePxPerMapUnit: +(basePx / 100).toFixed(4), floorWorldSize: [floorW, floorD] },
    zoomLevels: 'zoom prop 1 = reset view; zoom-in button multiplies by 1.2 (App caps at 3)',
    metersPerUnit: 'null: no physical scale',
  },
  measurements: { fontCheck: widths.fontCheck, fallbackCheck: widths.fallbackCheck, weightCheck: widths.weightCheck, names: widths.names.length, longestEnglish: longest },
  atlas,
  fit,
};
fs.writeFileSync(`${EV}/text-fit.json`, JSON.stringify(out, null, 1));
console.log('basePx/world', basePx.toFixed(2), 'px/map unit', (basePx / 100).toFixed(4), 'elev', elevationDeg.toFixed(2), 'flat', flat.toFixed(4));
console.log(JSON.stringify(atlas));
for (const k of Object.keys(fit)) console.log(k, JSON.stringify(fit[k].counts), 'raised', JSON.stringify(fit[k].countsRaisedBlocksOnly));
