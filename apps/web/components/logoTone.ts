// Owns: whether a logo would vanish on a colour, from its own pixels: the one rule of the roofs (map-render/roofLogoAtlas.ts) and of the lists and
// cards (PlaceLogo.tsx). Pure, and free of three.js: PlaceLogo is in the main bundle.
// Does not own: reading a file into pixels, or what an outline looks like.
import { contrastRatio, luminance } from './map-render/roofInk';

export const OUTLINE_DARK = '#17212B', OUTLINE_LIGHT = '#FFFFFF';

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

export interface CircleFit { scale: number; /** Shift of the picture, percent of the circle's width, applied after the scale. */ x: number; y: number }
/** The farthest solid pixel lies at this share of the circle's radius, and the picture's own box takes at most this share of its width and height. */
const REACH = .93, WIDEST = .84;
/**
 * How to scale and centre a logo so that it fills a round frame like a profile picture, without a pixel of it cut. `data` is a square of
 * `size` px RGBA with the picture contained and centred in it, as the frame shows it: the file's transparent bands do not count.
 */
export function fitCircle(data: Uint8ClampedArray, size: number): CircleFit | null {
  const read = readLogo(data, size, size); if (!read) return null;
  const { box } = read; const cx = box.x + box.width / 2, cy = box.y + box.height / 2; let far = 0;
  // The far corner of each solid pixel, so the whole pixel stays inside.
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (data[(y * size + x) * 4 + 3] >= 128) far = Math.max(far, Math.hypot(Math.abs(x + .5 - cx) + .5, Math.abs(y + .5 - cy) + .5));
  const scale = Math.min(far ? REACH * size / 2 / far : Infinity, WIDEST * size / Math.max(box.width, box.height));
  return { scale, x: (size / 2 - cx) * scale / size * 100, y: (size / 2 - cy) * scale / size * 100 };
}
