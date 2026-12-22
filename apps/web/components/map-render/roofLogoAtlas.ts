// Owns: the pictures of the roof logos (D130): loads each file once, draws it on its own light or dark plate, and packs all logos of a floor into one texture.
// Loaded lazily, after the map shows. Shared by every layout of the same logos (languages, themes), so only a published change draws it again.
// Does not own: where a logo goes (roofTextLayout.ts), the mesh (roofLogosModel.ts) or the files (lib/media-compress/logo.ts).
import * as THREE from 'three';
import { enqueueIdle } from '../../lib/idle-queue';
import { reportBrokenLogo } from './brokenLogos';

/** Transparent edge of a cell, so neighbours never mix when the map is far away. */
const GAP = 8;
/** The plate: corner radius, line and free edge around the logo, as shares of its side. */
const RADIUS = .2, LINE = .035, INSET = .1;
export const PLATE_LIGHT = '#FFFFFF', PLATE_DARK = '#17212B';
const LOAD_TIMEOUT_MS = 15_000, RETRY_MS = 2_000, PARALLEL = 4;

/** Side of a cell, px: the stored logo's own size (192) while the texture stays within 2048 px, less on a floor with very many logos. */
export const cellSizeFor = (count: number) => { const columns = Math.ceil(Math.sqrt(Math.max(1, count))); return [192, 160, 128, 96].find(size => columns * (size + 2 * GAP) <= 2048) ?? 64; };
export interface Cell { u0: number; v0: number; u1: number; v1: number }
export function atlasGrid(count: number) {
  const size = cellSizeFor(count); const pitch = size + 2 * GAP; const columns = Math.ceil(Math.sqrt(Math.max(1, count))); const rows = Math.ceil(Math.max(1, count) / columns);
  const width = columns * pitch; const height = rows * pitch;
  const at = (index: number) => ({ x: (index % columns) * pitch + GAP, y: Math.floor(index / columns) * pitch + GAP });
  const cell = (index: number): Cell => { const { x, y } = at(index); return { u0: x / width, v0: 1 - y / height, u1: (x + size) / width, v1: 1 - (y + size) / height }; };
  return { size, width, height, at, cell };
}

/**
 * What a logo needs behind it, from its own pixels (RGBA): `box` is the part that is not transparent, `plate` the colour more of its pixels stand out from.
 * A logo that fills its box edge to edge brings its own background and gets no free edge.
 */
export function readLogo(data: Uint8ClampedArray, width: number, height: number): { box: { x: number; y: number; width: number; height: number }; plate: 'light' | 'dark'; solid: boolean } | null {
  let x0 = width, y0 = height, x1 = -1, y1 = -1; let light = 0, dark = 0, opaque = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4; const alpha = data[i + 3];
    if (alpha < 24) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    if (alpha < 128) continue;
    opaque++;
    const lin = (v: number) => (v / 255) ** 2.2; const l = .2126 * lin(data[i]) + .7152 * lin(data[i + 1]) + .0722 * lin(data[i + 2]);
    // How many pixels would be lost (contrast under 2:1) on a white and on a dark plate.
    if (1.05 / (l + .05) < 2) light++; if ((l + .05) / .064 < 2) dark++;
  }
  if (x1 < 0) return null;
  const box = { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
  // White unless the logo loses a good part of itself on it: white keeps brand colours as people know them.
  return { box, plate: light > dark && light > opaque * .25 ? 'dark' : 'light', solid: opaque >= box.width * box.height * .97 };
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, side: number, radius: number) { c.beginPath(); c.roundRect(x, y, side, side, radius); }
/** Draws one logo on its plate. The line has the plate's opposite tone, so the plate shows on a roof of any colour. */
function drawCell(c: CanvasRenderingContext2D, image: CanvasImageSource & { naturalWidth: number; naturalHeight: number }, x: number, y: number, size: number, probe: CanvasRenderingContext2D): boolean {
  const p = probe.canvas.width; probe.clearRect(0, 0, p, p);
  const fit = p / Math.max(image.naturalWidth, image.naturalHeight); const w = image.naturalWidth * fit; const h = image.naturalHeight * fit;
  probe.drawImage(image, 0, 0, w, h);
  const read = readLogo(probe.getImageData(0, 0, p, p).data, p, p); if (!read) return false;
  const line = Math.max(2, size * LINE); const radius = size * RADIUS;
  c.save();
  roundRect(c, x, y, size, radius); c.fillStyle = read.plate === 'light' ? PLATE_DARK : PLATE_LIGHT; c.fill();
  roundRect(c, x + line, y + line, size - 2 * line, radius - line); c.fillStyle = read.plate === 'light' ? PLATE_LIGHT : PLATE_DARK; c.fill(); c.clip();
  const square = Math.abs(read.box.width - read.box.height) < p * .06;
  const inset = read.solid && square ? line : line + size * INSET; const room = size - 2 * inset;
  // The source part is widened by one probe pixel, so a soft edge is never cut.
  const sx = Math.max(0, (read.box.x - 1) / fit), sy = Math.max(0, (read.box.y - 1) / fit);
  const sw = Math.min(image.naturalWidth - sx, (read.box.width + 2) / fit), sh = Math.min(image.naturalHeight - sy, (read.box.height + 2) / fit);
  const scale = room / Math.max(sw, sh); c.imageSmoothingQuality = 'high';
  c.drawImage(image, sx, sy, sw, sh, x + (size - sw * scale) / 2, y + (size - sh * scale) / 2, sw * scale, sh * scale);
  c.restore();
  return true;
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

export interface LogoAtlas { texture: THREE.Texture; cells: ReadonlyMap<string, Cell>; stats: { logos: number; width: number; height: number; bytes: number; cell: number } }
type Entry = { atlas: Promise<LogoAtlas | null>; built: LogoAtlas | null; users: number; timer?: ReturnType<typeof setTimeout> };
const entries = new Map<string, Entry>();

async function build(urls: readonly string[], front: boolean): Promise<LogoAtlas | null> {
  const images = new Map<string, HTMLImageElement>(); const waiting = [...urls];
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    for (let url = waiting.shift(); url; url = waiting.shift()) { const at = url; await loadTwice(at).then(image => images.set(at, image), () => reportBrokenLogo(at)); }
  }));
  if (!images.size) return null;
  const list = [...images]; const grid = atlasGrid(list.length); const cells = new Map<string, Cell>();
  const canvas = document.createElement('canvas'); canvas.width = grid.width; canvas.height = grid.height;
  const context = canvas.getContext('2d'); const small = document.createElement('canvas'); small.width = small.height = 64;
  const probe = small.getContext('2d', { willReadFrequently: true });
  if (!context || !probe) return null;
  return new Promise(resolve => {
    let next = 0;
    enqueueIdle({ key: `roof-logos:${urls.join()}`, step: remaining => {
      try {
        while (next < list.length) {
          const [url, image] = list[next]; const { x, y } = grid.at(next);
          if (drawCell(context, image, x, y, grid.size, probe)) cells.set(url, grid.cell(next));
          next++;
          if (remaining() < 2 && next < list.length) return false;
        }
      } catch { resolve(null); return true; }
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.NoColorSpace; texture.premultiplyAlpha = true;
      texture.generateMipmaps = true; texture.minFilter = THREE.LinearMipmapLinearFilter; texture.magFilter = THREE.LinearFilter; texture.anisotropy = 4;
      resolve({ texture, cells, stats: { logos: cells.size, width: grid.width, height: grid.height, bytes: Math.round(grid.width * grid.height * 4 * 4 / 3), cell: grid.size } });
      return true;
    } }, front);
  });
}

/** The atlas of these logos, drawn once for as long as someone uses it. `release` keeps it a little longer: the next layout of the same logos asks for it right away. */
export function holdLogoAtlas(urls: readonly string[], /** Drawn ahead of other idle work. */ front = false): { atlas: Promise<LogoAtlas | null>; /** Already there: no wait, so a new layout replaces the old one in the same frame. */ built: LogoAtlas | null; release: () => void } {
  const sorted = [...new Set(urls)].sort(); const key = sorted.join('|');
  let entry = entries.get(key);
  if (!entry) {
    const made: Entry = entry = { atlas: Promise.resolve(null), built: null, users: 0 };
    made.atlas = build(sorted, front).then(atlas => { if (entries.get(key) !== made) { atlas?.texture.dispose(); return null; } made.built = atlas; return atlas; });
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
