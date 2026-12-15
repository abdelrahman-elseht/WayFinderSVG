// Owns: build-time display derivatives of each floor's master.svg, written next to it under apps/web/public/maps/<building>/<floor>/:
//   master.display.svg    original SVG with door symbols removed and drawing under or around raised blocks and lift/escalator footprints
//                         removed or clipped (map_display_filter.py; the ids, reasons and counts go to
//                         data/buildings/<building>/<floor>.display-removed.review.json), then masked so the
//                         raised room-block footprints and the wall-thickness gaps between them are transparent
//                         (footprint union closed with a data-derived radius, map_cut_mask.py; display-only, reproducible)
//   master.raster.avif    that display SVG rendered at 2048x1024 (ink colour + alpha coverage) and encoded to at most RASTER_BYTE_BUDGET bytes
// plus the manifest apps/web/lib/map-raster-manifest.json. Called from pipeline.mjs `prepare`/`all`.
// Does not own: master.svg (provenance source, never modified), the block selection (apps/web/components/blockFootprint.ts,
// shared with the runtime), runtime loading (apps/web/lib/map-raster.ts, FloorMap.tsx), or the admin editor (draws the original SVG).
// Rendering mirrors the old FloorMap.loadFloorTextures stretch (SVG viewBox -> 2048x1024) in headless Chromium. Encoding reuses the
// Compression app's AVIF settings (F:\projects\Compression, @jsquash/avif) with a quality search to the byte budget.
// Docs: docs/DECISIONS.md. Measurement scripts: scripts/perf/map-raster/.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

export const RASTER_WIDTH = 2048;
export const RASTER_HEIGHT = 1024;
// Shipped size cap per floor. One-value switch: change it (e.g. 35840 for the 35 KB candidate) and run `npm run raster:maps` or `prepare:maps`.
export const RASTER_BYTE_BUDGET = 35840; // user choice 2026-12-12: 35 KB looks the same as 46 KB
export const CANDIDATE_BYTE_BUDGET = 35840;
// Bump when rendering or encoder settings change so cached rasters regenerate.
export const RASTER_SETTINGS_VERSION = 10;
// Compression app settings (src/automatic-compression-worker.js) except speed: 10 there is for interactive use, 6 is smaller and fine offline.
export const AVIF_OPTIONS = { speed: 6, qualityAlpha: -1, bitDepth: 8, subsample: 2, enableSharpYUV: true };
export const BLOCK_FOOTPRINT_SOURCE = 'apps/web/components/blockFootprint.ts';
export const MANIFEST_PATH = 'apps/web/lib/map-raster-manifest.json';

const sha256 = data => createHash('sha256').update(data).digest('hex');
// Cache keys hash text with LF line endings so a Windows (CRLF) checkout and a fresh clone agree.
const textSha256 = text => sha256(String(text).replace(/\r\n/g, '\n'));

export const rasterFileFor = mapAsset => mapAsset.replace(/\/master\.svg$/, '/master.raster.avif');
export const displaySvgFileFor = mapAsset => mapAsset.replace(/\/master\.svg$/, '/master.display.svg');

// Loads the same block-selection module the runtime uses (it has no runtime imports).
export async function loadBlockFootprints(root) {
  const filename = path.join(root, BLOCK_FOOTPRINT_SOURCE);
  const output = ts.transpileModule(readFileSync(filename, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 }, fileName: filename }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(output).toString('base64')}`);
}

export const CUT_MASK_SCRIPT = 'scripts/integration/map_cut_mask.py';
export const DISPLAY_FILTER_SCRIPT = 'scripts/integration/map_display_filter.py';

function pythonCandidates(root) {
  const local = path.join(root, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  return process.env.PYTHON_EXECUTABLE ? [[process.env.PYTHON_EXECUTABLE]] : [[local], ['python3'], ['python'], ...(process.platform === 'win32' ? [['py', '-3']] : [])];
}

// Runs a shapely helper script: JSON on stdin, JSON on stdout. Tries each Python candidate until one has the dependencies.
function runPythonJson(root, script, payload, missingMessage) {
  const input = JSON.stringify(payload);
  for (const [command, ...args] of pythonCandidates(root)) {
    const result = spawnSync(command, [...args, '-X', 'utf8', path.join(root, script)], { input, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
    if (result.error || (result.status !== 0 && /No module named|not recognized|not found/i.test(`${result.stderr}`))) continue;
    if (result.status !== 0) throw new Error(`${script} failed: ${result.stderr.trim()}`);
    return JSON.parse(result.stdout);
  }
  throw new Error(missingMessage);
}

// Block footprints closed with a radius derived from measured wall gaps and corridor widths (see map_cut_mask.py), computed in polygon space.
export function computeCutMask(root, polygons, navigable) {
  return runPythonJson(root, CUT_MASK_SCRIPT, { polygons, navigable }, 'Python with shapely was not found (see the pipeline Python setup); needed to compute the display cut mask');
}

// Door symbols removed; drawing under or around raised blocks and lift/escalator footprints removed or clipped (see map_display_filter.py).
export function computeDisplayRemovals(root, svg, { blocks, lifts, columns, sofas, outline = /** @type {number[][][]} */ ([]), voids = /** @type {number[][][]} */ ([]), voidIds = /** @type {string[]} */ ([]) }, { arcIds, leafIds }) {
  return runPythonJson(root, DISPLAY_FILTER_SCRIPT, { svg, blocks, lifts, columns, sofas, outline, voids, voidIds, arcIds, leafIds }, 'Python with shapely was not found (see the pipeline Python setup); needed to find door symbols and block edges');
}

// Door swing arcs and leaves listed as door-gap candidates in the floor review data (ids of the original master.svg paths).
// Sofa footprint in drawing units (the 40 x 18 clear patch from data/buildings/B03/<floor>.seating.json placements).
const SOFA_SIZE = [40, 18];

// Closed rectangle about centre, rotated by rotation degrees with the SVG rotate() matrix (size[0] along the local x-axis).
export function rectPolygon(centre, size, rotation) {
  const [cx, cy] = centre;
  const [w, h] = size;
  const t = rotation * Math.PI / 180;
  const c = Math.cos(t), s = Math.sin(t);
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]);
}

// 3D columns (<floor>.columns.json) and sofa patches (<floor>.seating.json placements) as footprint polygons; a floor without a file has none.
export function readColumnsAndSofas(root, building, floor) {
  const columnsPath = path.join(root, 'data/buildings', building, `${floor}.columns.json`);
  const seatingPath = path.join(root, 'data/buildings', building, `${floor}.seating.json`);
  const columns = existsSync(columnsPath) ? JSON.parse(readFileSync(columnsPath, 'utf8')).columns.map(c => rectPolygon(c.centre, c.size, c.rotation)) : [];
  const sofas = existsSync(seatingPath) ? JSON.parse(readFileSync(seatingPath, 'utf8')).placements.map(p => rectPolygon(p.centre, SOFA_SIZE, p.rotation)) : [];
  return { columns, sofas };
}

// Void (atrium) outlines from <floor>.void.json: the polygons and their source path ids. The frame lines of a void are exempt from the display removal (see map_display_filter.py); a floor without a file has none.
export function readVoids(root, building, floor) {
  const voidPath = path.join(root, 'data/buildings', building, `${floor}.void.json`);
  if (!existsSync(voidPath)) return { voids: [], voidIds: [] };
  const voidFile = JSON.parse(readFileSync(voidPath, 'utf8'));
  return { voids: voidFile.voids.map(v => v.polygon), voidIds: voidFile.voids.flatMap(v => v.sourcePathIds) };
}

export function readReviewDoorIds(root, building, floor) {
  const review = JSON.parse(readFileSync(path.join(root, 'data/buildings', building, `${floor}.review.json`), 'utf8'));
  const gaps = review.doorGapCandidates ?? [];
  return {
    arcIds: [...new Set(gaps.map(gap => gap.arcPathId).filter(Boolean))].sort(),
    leafIds: [...new Set(gaps.map(gap => gap.leafPathId).filter(Boolean))].sort(),
  };
}

// Applies the filter result to the SVG text: whole path elements dropped by id, clipped paths given their kept parts as d.
export function editDisplayPaths(svg, { removed, clipped }) {
  const drop = new Set(removed.map(entry => entry.id));
  const clip = new Map(clipped.map(entry => [entry.id, entry.d]));
  return svg.replace(/<path\b[^>]*\/>/g, tag => {
    const id = tag.match(/\sid="([^"]*)"/)?.[1];
    if (drop.has(id)) return '';
    if (clip.has(id)) return tag.replace(/\sd="[^"]*"/, ` d="${clip.get(id)}"`);
    return tag;
  });
}

const DOOR_CATEGORY = new Set(['review-door-arc', 'review-door-leaf', 'door-symbol', 'door-arc-at-block']);
const CATEGORY_OF = { 'block-edge': 'blockEdges', 'block-clip': 'underAroundBlocksClipped', 'lift-escalator': 'liftsEscalators', 'lift-escalator-clip': 'liftsEscalatorsClipped', column: 'columns', 'column-clip': 'columnsClipped', 'sofa-patch': 'sofaPatch', 'sofa-patch-clip': 'sofaPatchClipped' };

// Audit trail of the display edits: one review file per floor, next to the floor data. Returns the counts for the manifest.
export function writeDisplayReview(root, floorData, removal) {
  const counts = { doors: 0, blockEdges: 0, underAroundBlocksClipped: 0, liftsEscalators: 0, liftsEscalatorsClipped: 0, columns: 0, columnsClipped: 0, sofaPatch: 0, sofaPatchClipped: 0 };
  for (const { reason } of removal.removed) counts[DOOR_CATEGORY.has(reason) ? 'doors' : CATEGORY_OF[reason]] += 1;
  for (const { reason } of removal.clipped) counts[CATEGORY_OF[reason]] += 1;
  const review = {
    schemaVersion: 2,
    floor: `${floorData.building.id}/${floorData.floor.id}`,
    method: 'Display-only edits to master.svg before the cut mask: door swing arcs and leaves from the review data, door symbols and curved door swings removed; drawing inside the building outline (the filled closed union of the navigable areas, rooms, blocks, lifts, columns and sofas) removed or clipped, except the outer envelope band (linework with at least 80 % of its length within 12 units of the outline boundary, which keeps the 6.5-unit wall-face margin); drawing outside the outline within 16 units of raised blocks, 3D columns, sofa patches and lift/escalator footprints removed (whole paths) or clipped (partial paths); the void frame lines of <floor>.void.json (listed source paths within 60 units of the void outline) are exempt from these rules and listed under restored. Rules: scripts/integration/map_display_filter.py. master.svg is not changed.',
    tolerances: removal.tolerances,
    counts: { removedPaths: removal.removed.length, clippedPaths: removal.clipped.length, restoredPaths: removal.restored.length, categories: counts },
    removed: removal.removed.map(({ id, layer, reason, extent, maxDistance, removedLength }) => ({ id, layer, reason, extent, maxDistance, removedLength })),
    clipped: removal.clipped.map(({ id, layer, reason, removedLength, keptLength }) => ({ id, layer, reason, removedLength, keptLength })),
    restored: removal.restored.map(({ id, layer, reason, restoredLength }) => ({ id, layer, reason, restoredLength })),
  };
  writeFileSync(path.join(root, 'data/buildings', floorData.building.id, `${floorData.floor.id}.display-removed.review.json`), `${JSON.stringify(review, null, 2)}\n`);
  return { removedPaths: removal.removed.length, clippedPaths: removal.clipped.length, restoredPaths: removal.restored.length, categories: counts };
}

// Original SVG wrapped in a mask: white everywhere, black over the cut polygons (rings per polygon, even-odd so holes stay open).
export function buildDisplaySvg(svg, polygons) {
  const viewBox = svg.match(/\bviewBox\s*=\s*["']([^"']+)["']/)?.[1].trim().split(/[\s,]+/).map(Number);
  const open = svg.match(/<svg\b[^>]*>/);
  const close = svg.lastIndexOf('</svg>');
  if (!viewBox || viewBox.length !== 4 || !open || close < 0) throw new Error('master.svg has no usable viewBox');
  const [x, y, w, h] = viewBox;
  const round = n => Math.round(n * 100) / 100;
  const shapes = polygons.map(rings => `<path fill-rule="evenodd" fill="#000" d="${rings.map(ring => `M${ring.map(([px, py]) => `${round(px)},${round(py)}`).join('L')}Z`).join('')}"/>`).join('');
  const mask = `<defs><mask id="display-block-cut" maskUnits="userSpaceOnUse" x="${x}" y="${y}" width="${w}" height="${h}"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff"/>${shapes}</mask></defs>`;
  const start = open.index + open[0].length;
  return `${svg.slice(0, start)}${mask}<g mask="url(#display-block-cut)">${svg.slice(start, close)}</g>${svg.slice(close)}`;
}

export function readManifest(root) {
  const file = path.join(root, MANIFEST_PATH);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
}

// A single opaque ink colour lets the runtime recover per-pixel ink coverage from the baked image; anything else falls back to the SVG.
export function svgInkColor(svg) {
  if (/opacity|<(?:text|image|linearGradient|radialGradient|pattern|filter|mask)\b/i.test(svg)) return null;
  const colors = new Set([...svg.matchAll(/\b(?:stroke|fill)="(#[0-9a-fA-F]{3,8})"/g)].map(match => match[1].toLowerCase()));
  return colors.size === 1 ? [...colors][0] : null;
}

export async function loadAvifEncoder(root) {
  const bases = [path.join(root, 'package.json'), path.join(process.env.COMPRESSION_APP_DIR ?? 'F:/projects/Compression', 'package.json')];
  for (const base of bases) {
    let packageDir;
    try { packageDir = path.dirname(createRequire(base).resolve('@jsquash/avif')); } catch { continue; }
    // Node cannot fetch the wasm by URL, so hand the single-thread module bytes to init() explicitly.
    const codec = await import(pathToFileURL(path.join(packageDir, 'encode.js')).href);
    await codec.init(await WebAssembly.compile(readFileSync(path.join(packageDir, 'codec/enc/avif_enc.wasm'))));
    return codec.default;
  }
  throw new Error('@jsquash/avif not found; install it or set COMPRESSION_APP_DIR to the Compression app folder');
}

export async function loadChromium(root) {
  const resolved = createRequire(path.join(root, 'package.json')).resolve('playwright-core');
  return (await import(pathToFileURL(resolved).href)).default.chromium;
}

export async function loadSharp(root) {
  return (await import(pathToFileURL(createRequire(path.join(root, 'package.json')).resolve('sharp')).href)).default;
}

// Draws the SVG exactly as the old texture loader did (stretch to the texture size) and returns RGBA with transparent background.
export async function renderFloorPixels(page, svg, sharp) {
  const dataUrl = await page.evaluate(async ({ svgText, width, height }) => {
    const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }));
    const image = new Image();
    await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error('SVG failed to load')); image.src = url; });
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d');
    context.drawImage(image, 0, 0, width, height);
    URL.revokeObjectURL(url);
    return canvas.toDataURL('image/png');
  }, { svgText: svg, width: RASTER_WIDTH, height: RASTER_HEIGHT });
  const { data, info } = await sharp(Buffer.from(dataUrl.split(',')[1], 'base64')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

// Colour planes are constant (see flattenInkColor) so they cost almost nothing; alpha quality is searched for the largest output within the budget.
export const COLOUR_QUALITY = 60;
export async function encodeToBudget(encode, pixels, budget = RASTER_BYTE_BUDGET) {
  const image = { data: new Uint8ClampedArray(pixels.data.buffer, pixels.data.byteOffset, pixels.data.byteLength), width: pixels.width, height: pixels.height };
  let low = 0, high = 100, best = null;
  while (low <= high) {
    const qualityAlpha = Math.ceil((low + high) / 2);
    const bytes = Buffer.from(await encode(image, { ...AVIF_OPTIONS, quality: COLOUR_QUALITY, qualityAlpha }));
    if (bytes.length <= budget) { best = { bytes, quality: qualityAlpha }; low = qualityAlpha + 1; } else high = qualityAlpha - 1;
  }
  if (!best) throw new Error(`No AVIF alpha quality fits ${budget} bytes at ${pixels.width}x${pixels.height}`);
  return best;
}

// Ink pixels all share one colour, so store that colour everywhere and let alpha carry the coverage: the encoder spends its budget on alpha.
export function flattenInkColor(pixels, inkColor) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(inkColor.slice(i, i + 2), 16));
  for (let i = 0; i < pixels.data.length; i += 4) { pixels.data[i] = r; pixels.data[i + 1] = g; pixels.data[i + 2] = b; }
}

export async function prepareMapRasters(root, bundles, { force = false } = {}) {
  const manifest = readManifest(root);
  const next = {};
  const footprints = await loadBlockFootprints(root);
  let browser, page, encode, sharp;
  try {
    for (const { floorData, graph } of bundles) {
      const key = `${floorData.building.id}/${floorData.floor.id}`;
      const svg = readFileSync(path.join(root, 'apps/web/public', floorData.floor.mapAsset.slice(1)), 'utf8');
      const blockPolygons = footprints.raisedBlockPolygons(floorData.rooms, floorData.mapFeatures ?? []);
      const navigable = graph?.navigableAreas ?? [];
      const reviewIds = readReviewDoorIds(root, floorData.building.id, floorData.floor.id);
      const roomBlocks = footprints.raisedBlockPolygons(floorData.rooms, []);
      const liftFootprints = (floorData.mapFeatures ?? []).filter(feature => feature.kind === 'elevator' || feature.kind === 'escalator').map(feature => feature.polygon);
      const { columns, sofas } = readColumnsAndSofas(root, floorData.building.id, floorData.floor.id);
      const { voids, voidIds } = readVoids(root, floorData.building.id, floorData.floor.id);
      const inputSha256 = sha256([textSha256(svg), sha256(JSON.stringify([blockPolygons, navigable, reviewIds, roomBlocks, liftFootprints, columns, sofas, voids, voidIds])), textSha256(readFileSync(path.join(root, CUT_MASK_SCRIPT), 'utf8')), textSha256(readFileSync(path.join(root, DISPLAY_FILTER_SCRIPT), 'utf8')), RASTER_BYTE_BUDGET].join(':'));
      const rasterAsset = rasterFileFor(floorData.floor.mapAsset);
      const displayAsset = displaySvgFileFor(floorData.floor.mapAsset);
      const rasterPath = path.join(root, 'apps/web/public', rasterAsset.slice(1));
      const displayPath = path.join(root, 'apps/web/public', displayAsset.slice(1));
      const previous = manifest[key];
      if (!force && previous && previous.inputSha256 === inputSha256 && previous.settingsVersion === RASTER_SETTINGS_VERSION && existsSync(rasterPath) && existsSync(displayPath)
        && sha256(readFileSync(rasterPath)).startsWith(previous.revision)) {
        next[key] = previous;
        console.log(`Raster current /${rasterAsset.slice(1)} (${previous.bytes} bytes)`);
        continue;
      }
      if (!browser) {
        browser = await (await loadChromium(root)).launch();
        page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
        encode = await loadAvifEncoder(root);
        sharp = await loadSharp(root);
      }
      const outline = [...navigable, ...floorData.rooms.map(room => room.polygon)];
      const removal = computeDisplayRemovals(root, svg, { blocks: roomBlocks, lifts: liftFootprints, columns, sofas, outline, voids, voidIds }, reviewIds);
      const display = writeDisplayReview(root, floorData, removal);
      const cut = computeCutMask(root, blockPolygons, navigable);
      const displaySvg = buildDisplaySvg(editDisplayPaths(svg, removal), cut.polygons);
      writeFileSync(displayPath, displaySvg);
      const inkColor = svgInkColor(svg);
      const pixels = await renderFloorPixels(page, displaySvg, sharp);
      if (inkColor) flattenInkColor(pixels, inkColor);
      const { bytes, quality } = await encodeToBudget(encode, pixels);
      writeFileSync(rasterPath, bytes);
      next[key] = {
        url: rasterAsset, revision: sha256(bytes).slice(0, 16), bytes: bytes.length, width: pixels.width, height: pixels.height,
        format: 'avif', quality, budget: RASTER_BYTE_BUDGET, inkColor, cut: { blocks: blockPolygons.length, radius: cut.radius, widestClosedGap: cut.widestClosedGap, openVoidPairs: cut.openVoidPairs, narrowestCorridor: cut.narrowestCorridor, wallGapPairs: cut.wallGapPairs, corridorPairs: cut.corridorPairs, rawArea: cut.rawArea, closedArea: cut.closedArea }, display, inputSha256, settingsVersion: RASTER_SETTINGS_VERSION,
      };
      console.log(`Rendered /${rasterAsset.slice(1)}: ${bytes.length} bytes, AVIF alpha quality ${quality}, ${blockPolygons.length} blocks, closing r=${cut.radius} (closes wall gaps <= ${cut.widestClosedGap}, narrowest corridor ${cut.narrowestCorridor}, ${cut.openVoidPairs} wide voids left open), ink ${inkColor ?? 'mixed'}, display edits ${JSON.stringify(display)}`);
    }
  } finally {
    await browser?.close();
  }
  const sorted = Object.fromEntries(Object.entries(next).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(path.join(root, MANIFEST_PATH), `${JSON.stringify(sorted, null, 2)}\n`);
  return sorted;
}
