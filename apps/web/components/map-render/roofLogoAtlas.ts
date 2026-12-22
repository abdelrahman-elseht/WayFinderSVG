// Owns: the pictures of the roof logos (D130): loads each file once, draws the logo alone on transparent pixels, adds a thin outline of its own shape only where it would vanish on its roof, and packs all logos of a floor into one texture.
// Loaded lazily, after the map shows. Shared by every layout with the same logos on the same roof colours (languages), so only a published change or a change of roof colours draws it again.
// Does not own: where a logo goes (roofTextLayout.ts), the mesh (roofLogosModel.ts) or the files (lib/media-compress/logo.ts).
import * as THREE from 'three';
import { enqueueIdle } from '../../lib/idle-queue';
import { reportBrokenLogo } from './brokenLogos';
import { contrastRatio, luminance } from './roofInk';

/** Transparent edge of a cell, so neighbours never mix when the map is far away. */
const GAP = 8;
/** The outline's width, as a share of the cell's side. */
const LINE = .03;
export const OUTLINE_DARK = '#17212B', OUTLINE_LIGHT = '#FFFFFF';
const LOAD_TIMEOUT_MS = 15_000, RETRY_MS = 2_000, PARALLEL = 4;

/** Side of a cell, px: the stored logo's own size (192) while the texture stays within 2048 px, less on a floor with very many logos. */
export const cellSizeFor = (count: number) => { const columns = Math.ceil(Math.sqrt(Math.max(1, count))); return [192, 160, 128, 96].find(size => columns * (size + 2 * GAP) <= 2048) ?? 64; };
export const outlineWidth = (size: number) => Math.max(2, size * LINE);
export interface Cell { u0: number; v0: number; u1: number; v1: number }
export function atlasGrid(count: number) {
  const size = cellSizeFor(count); const pitch = size + 2 * GAP; const columns = Math.ceil(Math.sqrt(Math.max(1, count))); const rows = Math.ceil(Math.max(1, count) / columns);
  const width = columns * pitch; const height = rows * pitch;
  const at = (index: number) => ({ x: (index % columns) * pitch + GAP, y: Math.floor(index / columns) * pitch + GAP });
  const cell = (index: number): Cell => { const { x, y } = at(index); return { u0: x / width, v0: 1 - y / height, u1: (x + size) / width, v1: 1 - (y + size) / height }; };
  return { size, width, height, at, cell };
}

export interface LogoRead { box: { x: number; y: number; width: number; height: number }; /** WCAG relative luminance of each solid pixel. */ solid: number[] }
const linear = (v: number) => { const s = v / 255; return s <= .03928 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4; };
/** What a logo's own pixels (RGBA) say: `box` is the part that is not transparent, `solid` how light each of its solid pixels is. */
export function readLogo(data: Uint8ClampedArray, width: number, height: number): LogoRead | null {
  let x0 = width, y0 = height, x1 = -1, y1 = -1; const solid: number[] = [];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4; const alpha = data[i + 3];
    if (alpha < 24) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    if (alpha >= 128) solid.push(.2126 * linear(data[i]) + .7152 * linear(data[i + 1]) + .0722 * linear(data[i + 2]));
  }
  if (x1 < 0) return null;
  return { box: { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }, solid };
}

/** The outline a logo needs on a roof: none, unless more than a quarter of its solid pixels have contrast under 2:1 there; then the tone that stands out from the roof. */
export function outlineFor(solid: readonly number[], roof: string): string | null {
  const under = luminance(roof); let lost = 0;
  for (const l of solid) if ((Math.max(l, under) + .05) / (Math.min(l, under) + .05) < 2) lost++;
  if (!(lost > solid.length * .25)) return null;
  return contrastRatio(OUTLINE_DARK, roof) >= contrastRatio(OUTLINE_LIGHT, roof) ? OUTLINE_DARK : OUTLINE_LIGHT;
}
/** One cell per picture and outline: the same logo on two roof colours may need two. */
export const cellKey = (url: string, outline: string | null) => `${url}|${outline ?? ''}`;

type Picture = CanvasImageSource & { naturalWidth: number; naturalHeight: number };
function probeLogo(image: Picture, probe: CanvasRenderingContext2D): LogoRead | null {
  const p = probe.canvas.width; probe.clearRect(0, 0, p, p);
  const fit = p / Math.max(image.naturalWidth, image.naturalHeight);
  probe.drawImage(image, 0, 0, image.naturalWidth * fit, image.naturalHeight * fit);
  return readLogo(probe.getImageData(0, 0, p, p).data, p, p);
}

/**
 * Draws one logo alone, trimmed to its own box. Size and place are the same with and without an outline: the margin is always there.
 * The outline is the logo's shape in one tone, stamped around a circle (and half way, so thin strokes leave no hole) behind the logo.
 */
function drawCell(c: CanvasRenderingContext2D, image: Picture, read: LogoRead, outline: string | null, x: number, y: number, size: number, mask: CanvasRenderingContext2D, p: number) {
  const line = outlineWidth(size); const inset = line + 2; const room = size - 2 * inset;
  const fit = p / Math.max(image.naturalWidth, image.naturalHeight);
  // The source part is widened by one probe pixel, so a soft edge is never cut.
  const sx = Math.max(0, (read.box.x - 1) / fit), sy = Math.max(0, (read.box.y - 1) / fit);
  const sw = Math.min(image.naturalWidth - sx, (read.box.width + 2) / fit), sh = Math.min(image.naturalHeight - sy, (read.box.height + 2) / fit);
  const scale = room / Math.max(sw, sh); const w = sw * scale, h = sh * scale;
  const dx = (size - w) / 2, dy = (size - h) / 2;
  c.imageSmoothingQuality = 'high';
  if (outline) {
    mask.canvas.width = mask.canvas.height = size; mask.imageSmoothingQuality = 'high';
    mask.drawImage(image, sx, sy, sw, sh, dx, dy, w, h);
    mask.globalCompositeOperation = 'source-in'; mask.fillStyle = outline; mask.fillRect(0, 0, size, size); mask.globalCompositeOperation = 'source-over';
    for (const radius of [line, line / 2]) for (let i = 0; i < 16; i++) c.drawImage(mask.canvas, x + radius * Math.cos(i * Math.PI / 8), y + radius * Math.sin(i * Math.PI / 8));
  }
  c.drawImage(image, sx, sy, sw, sh, x + dx, y + dy, w, h);
}

function load(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image(); image.decoding = 'async'; image.setAttribute('fetchpriority', 'low');
    const timer = setTimeout(() => { image.src = ''; reject(new Error('timeout')); }, LOAD_TIMEOUT_MS);
    image.onerror = () => { clearTimeout(timer); reject(new Error('failed')); };
    image.src = url;
    image.decode().then(() => { clearTimeout(timer); resolve(image); }, () => { clearTimeout(timer); reject(new Error('failed')); });
  });
}
const loadTwice = (url: string) => load(url).catch(() => new Promise(resolve => setTimeout(resolve, RETRY_MS)).then(() => load(url)));

export interface LogoAtlas {
  texture: THREE.Texture; /** By `cellKey`. */ cells: ReadonlyMap<string, Cell>; /** By url: `LogoRead.solid`. */ solid: ReadonlyMap<string, readonly number[]>;
  /** The outline's width in texture coordinates, for the one drawn on a selected roof (roofLogosModel.ts). */ line: readonly [number, number];
  stats: { logos: number; cells: number; width: number; height: number; bytes: number; cell: number };
}
/** A logo and the colour of a roof it stands on. */
export type LogoUse = readonly [url: string, roof: string];
type Entry = { atlas: Promise<LogoAtlas | null>; built: LogoAtlas | null; users: number; timer?: ReturnType<typeof setTimeout> };
const entries = new Map<string, Entry>();

async function build(uses: readonly LogoUse[], key: string, front: boolean): Promise<LogoAtlas | null> {
  const images = new Map<string, HTMLImageElement>(); const waiting = [...new Set(uses.map(([url]) => url))];
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    for (let url = waiting.shift(); url; url = waiting.shift()) { const at = url; await loadTwice(at).then(image => images.set(at, image), () => reportBrokenLogo(at)); }
  }));
  if (!images.size) return null;
  const small = document.createElement('canvas'); small.width = small.height = 64;
  const probe = small.getContext('2d', { willReadFrequently: true });
  const canvas = document.createElement('canvas'); const context = canvas.getContext('2d'); const mask = document.createElement('canvas').getContext('2d');
  if (!context || !probe || !mask) return null;
  return new Promise(resolve => {
    // First every picture is read, which says which cells are needed; then the cells are drawn.
    const unread = [...images]; const reads = new Map<string, LogoRead>(); const cells = new Map<string, Cell>();
    let list: [string, { url: string; outline: string | null }][] | null = null; let grid = atlasGrid(1); let next = 0;
    enqueueIdle({ key: `roof-logos:${key}`, step: remaining => {
      try {
        while (!list) {
          const item = unread.shift();
          if (item) { const read = probeLogo(item[1], probe); if (read) reads.set(item[0], read); }
          else {
            list = [...new Map(uses.flatMap(([url, roof]) => { const read = reads.get(url); if (!read) return []; const outline = outlineFor(read.solid, roof); return [[cellKey(url, outline), { url, outline }] as [string, { url: string; outline: string | null }]]; }))];
            grid = atlasGrid(list.length); canvas.width = grid.width; canvas.height = grid.height;
          }
          if (remaining() < 2) return false;
        }
        while (next < list.length) {
          const [at, { url, outline }] = list[next]; const { x, y } = grid.at(next);
          drawCell(context, images.get(url)!, reads.get(url)!, outline, x, y, grid.size, mask, small.width); cells.set(at, grid.cell(next));
          next++;
          if (remaining() < 2 && next < list.length) return false;
        }
      } catch { resolve(null); return true; }
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.NoColorSpace; texture.premultiplyAlpha = true;
      texture.generateMipmaps = true; texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter; texture.anisotropy = 4;
      const width = outlineWidth(grid.size);
      resolve({ texture, cells, solid: new Map([...reads].map(([url, read]) => [url, read.solid])), line: [width / grid.width, width / grid.height], stats: { logos: reads.size, cells: cells.size, width: grid.width, height: grid.height, bytes: Math.round(grid.width * grid.height * 4 * 4 / 3), cell: grid.size } });
      return true;
    } }, front);
  });
}

/** The atlas of these logos on these roofs, drawn once for as long as someone uses it. `release` keeps it a little longer: the next layout of the same logos asks for it right away. */
export function holdLogoAtlas(uses: readonly LogoUse[], /** Drawn ahead of other idle work. */ front = false): { atlas: Promise<LogoAtlas | null>; /** Already there: no wait, so a new layout replaces the old one in the same frame. */ built: LogoAtlas | null; release: () => void } {
  const unique = new Map(uses.map(use => [use.join(' '), use])); const sorted = [...unique.keys()].sort(); const key = sorted.join('|');
  let entry = entries.get(key);
  if (!entry) {
    const made: Entry = entry = { atlas: Promise.resolve(null), built: null, users: 0 };
    made.atlas = build(sorted.map(item => unique.get(item)!), key, front).then(atlas => { if (entries.get(key) !== made) { atlas?.texture.dispose(); return null; } made.built = atlas; return atlas; });
    entries.set(key, made);
  }
  const held = entry; held.users++; clearTimeout(held.timer);
  let released = false;
  return { atlas: held.atlas, built: held.built, release() {
    if (released) return; released = true;
    if (--held.users) return;
    held.timer = setTimeout(() => { if (held.users || entries.get(key) !== held) return; entries.delete(key); held.built?.texture.dispose(); }, 5_000);
  } };
}
