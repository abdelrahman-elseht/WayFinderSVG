// Owns: pure geometry and fit logic that decides how a room name lies on a block roof: dominant edge direction,
// largest usable area (grid inscribed rectangle), text orientation, line wrapping, font size, name+code / code-only / none.
// Does not own: text measuring (injected), atlas/mesh building (roofNamesModel.ts), colours (roofInk.ts) or camera/zoom tiers.
// Units: plan (map) units, the same as room polygons; world = plan / 100. Related decisions: docs/DECISIONS.md D018.
export type Pt = readonly [number, number];
export type TextDir = 'ltr' | 'rtl';
/** Ink metrics of one line in em units (font size 1): width, and ascent/descent measured from the baseline. */
export interface LineMetrics { width: number; ascent: number; descent: number }
export type MeasureLine = (text: string, dir: TextDir) => LineMetrics;
/** 'logo' = the logo alone: the roof has no room for a readable name beside it (D130). */
export type RoofLabelMode = 'name' | 'wrapped' | 'name-code' | 'code' | 'logo' | 'none';
/** Another block's roof: its text must not cover it (D041). `top` is the roof height in world units, like RoofLabelInput.top. */
export interface Obstacle { id: string; polygon: readonly Pt[]; top: number }

/** CMS roof-name options that change layout (colour does not; see labelModel.ts). Absent = automatic fit, normal size. */
export type RoofContentChoice = 'name' | 'code' | 'both';
export type RoofSizeChoice = 'smaller' | 'normal' | 'larger';
/** Multiplier on the maximum font size; the legibility minimum and the roof polygon still clamp the result. */
export const ROOF_SIZE_FACTOR: Record<RoofSizeChoice, number> = { smaller: .8, normal: 1, larger: 1.25 };
export interface RoofLabelInput { id: string; polygon: readonly Pt[]; name: string; code: string; dir: TextDir; /** Direction of the code line; a room code is always left to right, "Coming soon" follows the language. */ codeDir?: TextDir; hidden?: boolean; content?: RoofContentChoice; size?: RoofSizeChoice; /** The visitor's text size (accessibility panel, D053): multiplies the size cap like `size`. Default 1. */ textScale?: number; /** Roof height in world units (RoofNameBlock.top): lifts the text on screen, so label collisions use it (roofLabelGrow.ts). */ top?: number; /** Address of the logo that shares the roof with the name (D130). */ logo?: string; /** The logo never takes the place of this name (a toilet must keep saying whose it is). */ keepName?: boolean }
/** Screen basis of the fixed orthographic camera, as plan-plane vectors (see cameraScreenBasis). */
export interface ScreenBasis { right: Pt; up: Pt; /** Screen-up share of one world unit of height. */ upY?: number }
export interface LayoutOptions {
  /** Screen px per plan unit at the scale this layout must stay legible at. */
  pxPerPlan: number;
  /** Smallest legible em on the smaller screen axis, in px. */
  minEmPx: number;
  /** Largest font size in plan units (shared by every zoom tier so capped text never jumps). */
  maxFontPlan: number;
  /** First growth round target (roofLabelGrow.ts), plan units: every label reaches this before any grows further. */
  firstFontPlan?: number;
  basis: ScreenBasis;
  /** Every block's roof on the floor (the block's own entry is skipped): glyph quads never cover another roof on screen. */
  obstacles?: readonly Obstacle[];
}
export interface RoofLine {
  text: string; dir: TextDir;
  /** Ink quad corners in plan coordinates: top-left, top-right, bottom-right, bottom-left in the text frame. */
  quad: [Pt, Pt, Pt, Pt];
}
export interface RoofLabelLayout {
  id: string; mode: RoofLabelMode; lines: RoofLine[];
  /** Font size in plan units; effective em px = fontPlan * pxPerPlan * screen scale of the smaller text axis. */
  fontPlan: number; emPx: number;
  center: Pt;
  /** Baseline direction in plan coordinates (unit vector, never pointing left on screen). */
  baseline: Pt;
  /** True when the text runs across the dominant edge direction (turned 90 degrees for a tall narrow block). */
  rotated: boolean;
  /** Square of the logo, corners as in a text quad but always the right way up for the default view, even beside a name that runs up the roof. */
  logo?: { url: string; quad: [Pt, Pt, Pt, Pt]; /** Side in plan units. */ side: number };
}

export const PAD_X_EM = .3;
export const PAD_Y_EM = .22;
const LINE_PITCH_EM = 1.15;
export const CODE_SCALE = .88;
const GRID_SHORT = 22;
const GRID_LONG = 96;
export const MAX_LINES = 5;
/** D041 (final): names are always drawn on their own roof, as large as fits (no size floor; the layout is recomputed per zoom tier so they grow). */
export const NAME_MIN_SCALES = [1] as const;
/** Text whose baseline climbs steeper than this on screen counts as vertical and is only used when it is clearly larger (D041). */
const STEEP_TAN = Math.tan(50 * Math.PI / 180);
const STEEP_GAIN = 1.3;

/** D130, sizes on screen at the zoom the layout is for: a name shares its roof with a logo only while both stay readable. */
export const LOGO_MIN_PX = 22;
export const NAME_BESIDE_LOGO_MIN_PX = 8;
/** A phone showing the whole floor: smaller logos and names are still better than none, and a logo says more than a name too small to read. */
export const LOGO_SMALL_PX = 14;
const NAME_SMALL_PX = 6;
/** Logo side beside or above a name, in em of the name. The largest is also the cap of a logo that stands alone (in em of the largest name). */
const LOGO_SIDES_EM = [3.2, 2.6, 2, 1.6] as const;
const LOGO_GAP_EM = .35;
/** Free edge around a logo that stands alone, as a share of its side. */
const LOGO_ALONE_PAD = .08;

/** Camera basis from its offset to the target: screen right/up expressed in the plan plane (x, y of plan = world x, z). */
export function cameraScreenBasis(offset: readonly [number, number, number]): ScreenBasis {
  const length = Math.hypot(...offset);
  const f = [-offset[0] / length, -offset[1] / length, -offset[2] / length];
  const rLen = Math.hypot(offset[2], offset[0]);
  const r = [offset[2] / rLen, 0, -offset[0] / rLen]; // same right vector the app camera framing uses
  const up = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  return { right: [r[0], r[2]], up: [up[0], up[2]], upY: up[1] };
}

const screenLength = (basis: ScreenBasis, v: Pt) => Math.hypot(basis.right[0] * v[0] + basis.right[1] * v[1], basis.up[0] * v[0] + basis.up[1] * v[1]);
/** Up direction of text with baseline b, in plan coordinates (text is read from above, never mirrored). */
export const upOf = (b: Pt): Pt => [b[1], -b[0]];
/** Screen length of one em along the smaller text axis, per plan unit of font size, at 1 px per plan unit. */
export function axisScale(basis: ScreenBasis, b: Pt) { return Math.min(screenLength(basis, b), screenLength(basis, upOf(b))); }
/** Baseline pointing to the screen's right half so text never reads upside down. */
export function readable(basis: ScreenBasis, b: Pt): Pt {
  const dot = basis.right[0] * b[0] + basis.right[1] * b[1];
  return dot >= 0 ? b : [-b[0], -b[1]];
}

// ---------------------------------------------------------------- polygon helpers

export function pointInPolygon(p: Pt, poly: readonly Pt[], eps = 1e-7): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]; const [xj, yj] = poly[j];
    const cross = (p[0] - xi) * (yj - yi) - (p[1] - yi) * (xj - xi);
    if (Math.abs(cross) <= eps * Math.hypot(xj - xi, yj - yi) && p[0] >= Math.min(xi, xj) - eps && p[0] <= Math.max(xi, xj) + eps && p[1] >= Math.min(yi, yj) - eps && p[1] <= Math.max(yi, yj) + eps) return true;
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function segmentsCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o = (p: Pt, q: Pt, r: Pt) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = o(c, d, a); const d2 = o(c, d, b); const d3 = o(a, b, c); const d4 = o(a, b, d);
  return ((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9)) && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9));
}

/** True when a convex quad lies inside the polygon: corners inside, no polygon vertex strictly inside it, no edge crossing it. */
export function quadInsidePolygon(quad: readonly Pt[], poly: readonly Pt[]): boolean {
  for (const corner of quad) if (!pointInPolygon(corner, poly)) return false;
  for (let i = 0; i < quad.length; i++) {
    const a = quad[i]; const b = quad[(i + 1) % quad.length];
    for (let k = 0; k < poly.length; k++) if (segmentsCross(a, b, poly[k], poly[(k + 1) % poly.length])) return false;
  }
  const side = (a: Pt, b: Pt, p: Pt) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  const orient = Math.sign(side(quad[0], quad[1], quad[2])) || 1;
  for (const v of poly) {
    let strictly = true;
    for (let i = 0; i < quad.length; i++) if (orient * side(quad[i], quad[(i + 1) % quad.length], v) <= 1e-9) { strictly = false; break; }
    if (strictly) return false;
  }
  return true;
}

/** Length-weighted dominant edge direction folded to a quarter turn, in (-pi/4, pi/4]. */
export function dominantAngle(poly: readonly Pt[]): number {
  let c = 0; let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]; const b = poly[(i + 1) % poly.length];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]); const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    c += length * Math.cos(4 * angle); s += length * Math.sin(4 * angle);
  }
  return Math.atan2(s, c) / 4;
}

// ---------------------------------------------------------------- free-area grid (inscribed rectangle search)

/** Plain ray-cast containment (no edge tolerance), for the many cell and corner tests of the obstacle checks. */
export function within(p: Pt, poly: readonly Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i]; const b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside; }
  return inside;
}
/** True when a convex quad and a polygon share area (corner in, vertex in, or edges crossing). */
export function quadOverlapsPolygon(quad: readonly Pt[], poly: readonly Pt[]): boolean {
  for (const corner of quad) if (within(corner, poly)) return true;
  for (const v of poly) if (within(v, quad)) return true;
  for (let i = 0; i < quad.length; i++) { const a = quad[i]; const b = quad[(i + 1) % quad.length]; for (let k = 0; k < poly.length; k++) if (segmentsCross(a, b, poly[k], poly[(k + 1) % poly.length])) return true; }
  return false;
}
/**
 * The other roofs as seen from this block's roof plane: a roof at another height is shifted on screen, which is the same as shifting
 * its polygon in plan by a vector along the screen's up direction. Only roofs whose box meets this block's box (grown by `reach`) are kept.
 */
export function blockersFor(id: string, polygon: readonly Pt[], top: number | undefined, options: LayoutOptions, reach = 0): Pt[][] {
  const list = options.obstacles; if (!list?.length) return [];
  const upY = options.basis.upY ?? 0; const [ux, uy] = options.basis.up; const uu = ux * ux + uy * uy || 1;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of polygon) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const out: Pt[][] = [];
  for (const other of list) {
    if (other.id === id) continue;
    const k = ((top ?? 0) - other.top) * 100 * upY / uu; const dx = k * ux; const dy = k * uy;
    let a0 = Infinity, b0 = Infinity, a1 = -Infinity, b1 = -Infinity;
    for (const [x, y] of other.polygon) { a0 = Math.min(a0, x - dx); a1 = Math.max(a1, x - dx); b0 = Math.min(b0, y - dy); b1 = Math.max(b1, y - dy); }
    if (a0 > x1 + reach || a1 < x0 - reach || b0 > y1 + reach || b1 < y0 - reach) continue;
    out.push(other.polygon.map(([x, y]) => [x - dx, y - dy] as Pt));
  }
  return out;
}

interface Grid {
  nx: number; ny: number; csx: number; csy: number; x0: number; y0: number; cos: number; sin: number;
  filled: Uint8Array; integral: Int32Array; target: Pt;
}

function buildGrid(poly: readonly Pt[], angle: number, blockers: readonly (readonly Pt[])[] = []): Grid {
  const cos = Math.cos(angle); const sin = Math.sin(angle);
  const rot = poly.map(([x, y]) => [x * cos + y * sin, -x * sin + y * cos] as Pt);
  let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
  for (const [x, y] of rot) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  const w = Math.max(maxX - minX, 1e-6); const h = Math.max(maxY - minY, 1e-6);
  const cs = Math.max(Math.min(w, h) / GRID_SHORT, Math.max(w, h) / GRID_LONG);
  const nx = Math.max(1, Math.ceil(w / cs - 1e-9)); const ny = Math.max(1, Math.ceil(h / cs - 1e-9));
  const csx = w / nx; const csy = h / ny; // cells tile the bounding box exactly, so a plain rectangle is fully and symmetrically free
  const filled = new Uint8Array(nx * ny);
  const levels = new Uint8Array(nx);
  const xs: number[] = [];
  const spansAt = (y: number, mark: (a: number, b: number) => void) => {
    xs.length = 0;
    for (let i = 0; i < rot.length; i++) {
      const [ax, ay] = rot[i]; const [bx, by] = rot[(i + 1) % rot.length];
      if ((ay <= y) !== (by <= y)) xs.push(ax + (y - ay) * (bx - ax) / (by - ay));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) mark(xs[k], xs[k + 1]);
  };
  for (let r = 0; r < ny; r++) {
    levels.fill(0);
    const top = minY + r * csy; const bottom = top + csy;
    [top + csy * .02, top + csy * .5, bottom - csy * .02].forEach((y, level) => {
      spansAt(y, (a, b) => {
        const first = Math.max(0, Math.ceil((a - minX) / csx - 1e-6)); const last = Math.min(nx - 1, Math.floor((b - minX) / csx + 1e-6) - 1);
        for (let c = first; c <= last; c++) levels[c] |= 1 << level;
      });
    });
    for (let c = 0; c < nx; c++) if (levels[c] === 7) filled[r * nx + c] = 1;
  }
  // Cells under another roof are not free (centre and four corners tested, in the grid's own frame, only for cells inside each roof's box).
  for (const blocker of blockers) {
    const rotated = blocker.map(([x, y]) => [x * cos + y * sin, -x * sin + y * cos] as Pt);
    let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity; for (const [x, y] of rotated) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); }
    const c0 = Math.max(0, Math.floor((bx0 - minX) / csx)); const c1 = Math.min(nx - 1, Math.floor((bx1 - minX) / csx));
    const r0 = Math.max(0, Math.floor((by0 - minY) / csy)); const r1 = Math.min(ny - 1, Math.floor((by1 - minY) / csy));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      if (!filled[r * nx + c]) continue;
      const xa = minX + c * csx; const ya = minY + r * csy;
      if (within([xa + csx / 2, ya + csy / 2], rotated) || within([xa, ya], rotated) || within([xa + csx, ya], rotated) || within([xa, ya + csy], rotated) || within([xa + csx, ya + csy], rotated)) filled[r * nx + c] = 0;
    }
  }
  const integral = new Int32Array((nx + 1) * (ny + 1));
  for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) {
    integral[(r + 1) * (nx + 1) + c + 1] = filled[r * nx + c] + integral[r * (nx + 1) + c + 1] + integral[(r + 1) * (nx + 1) + c] - integral[r * (nx + 1) + c];
  }
  // Distance to the nearest empty cell (chamfer), then the distance-squared weighted centre of the free area as the target.
  const dist = new Float32Array(nx * ny);
  const at = (c: number, r: number) => (c < 0 || r < 0 || c >= nx || r >= ny ? 0 : dist[r * nx + c]);
  for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) if (filled[r * nx + c]) dist[r * nx + c] = Math.min(at(c - 1, r) + 1, at(c, r - 1) + 1, at(c - 1, r - 1) + Math.SQRT2, at(c + 1, r - 1) + Math.SQRT2);
  for (let r = ny - 1; r >= 0; r--) for (let c = nx - 1; c >= 0; c--) if (filled[r * nx + c]) dist[r * nx + c] = Math.min(dist[r * nx + c], at(c + 1, r) + 1, at(c, r + 1) + 1, at(c + 1, r + 1) + Math.SQRT2, at(c - 1, r + 1) + Math.SQRT2);
  let wSum = 0; let tx = 0; let ty = 0;
  for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) { const d = dist[r * nx + c]; if (d > 0) { const weight = d * d; wSum += weight; tx += weight * (c + .5); ty += weight * (r + .5); } }
  return { nx, ny, csx, csy, x0: minX, y0: minY, cos, sin, filled, integral, target: wSum ? [tx / wSum, ty / wSum] : [nx / 2, ny / 2] };
}

const cellsFor = (size: number, cs: number) => Math.max(1, Math.ceil(size / cs - 1e-6));
function rectFree(g: Grid, c0: number, r0: number, wc: number, hc: number) {
  const stride = g.nx + 1; const i = g.integral;
  return i[(r0 + hc) * stride + c0 + wc] - i[r0 * stride + c0 + wc] - i[(r0 + hc) * stride + c0] + i[r0 * stride + c0] === wc * hc;
}
/** True when a w x h (grid frame, plan units) rectangle fits in free area. */
function fitsAnywhere(g: Grid, w: number, h: number): boolean {
  const wc = cellsFor(w, g.csx); const hc = cellsFor(h, g.csy);
  if (wc > g.nx || hc > g.ny) return false;
  for (let r = 0; r + hc <= g.ny; r++) for (let c = 0; c + wc <= g.nx; c++) if (rectFree(g, c, r, wc, hc)) return true;
  return false;
}
/** Centre (grid frame, plan units) of the fitting placement closest to the free area's weighted centre. */
function nearestPlacement(g: Grid, w: number, h: number): Pt | null {
  const wc = cellsFor(w, g.csx); const hc = cellsFor(h, g.csy);
  let best: Pt | null = null; let bestD = Infinity;
  for (let r = 0; r + hc <= g.ny; r++) for (let c = 0; c + wc <= g.nx; c++) {
    if (!rectFree(g, c, r, wc, hc)) continue;
    const dx = c + wc / 2 - g.target[0]; const dy = r + hc / 2 - g.target[1]; const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = [c + wc / 2, r + hc / 2]; }
  }
  return best ? [g.x0 + best[0] * g.csx, g.y0 + best[1] * g.csy] : null;
}

// ---------------------------------------------------------------- text boxes

export interface BoxLine { text: string; dir: TextDir; scale: number; baseline: number; metrics: LineMetrics }
export interface TextBox { lines: BoxLine[]; width: number; height: number; /** y of the box centre relative to the first baseline, em */ midY: number; /** Shift of the text's centre along the baseline, em. */ textX?: number; /** Logo square: side and centre relative to the box centre, em (x along the baseline, y down the page). */ logo?: { side: number; x: number; y: number } }

export function boxOf(parts: { text: string; dir: TextDir; scale: number }[], measure: MeasureLine): TextBox {
  const lines: BoxLine[] = []; let baseline = 0;
  parts.forEach((part, index) => {
    if (index) baseline += LINE_PITCH_EM * part.scale;
    lines.push({ ...part, baseline, metrics: measure(part.text, part.dir) });
  });
  const top = lines[0].baseline - lines[0].metrics.ascent * lines[0].scale;
  const last = lines[lines.length - 1];
  const bottom = last.baseline + last.metrics.descent * last.scale;
  const width = Math.max(...lines.map(line => line.metrics.width * line.scale));
  return { lines, width, height: bottom - top, midY: (top + bottom) / 2 };
}

/** The text box with a logo above it, or on the side where reading starts (right in Arabic). */
export function withLogo(text: TextBox, side: number, place: 'above' | 'start', dir: TextDir): TextBox {
  if (place === 'above') {
    const height = side + LOGO_GAP_EM + text.height;
    return { lines: text.lines, width: Math.max(text.width, side), height, midY: text.midY - (height - text.height) / 2, logo: { side, x: 0, y: (side - height) / 2 } };
  }
  const width = side + LOGO_GAP_EM + text.width; const start = dir === 'rtl' ? 1 : -1;
  return { lines: text.lines, width, height: Math.max(text.height, side), midY: text.midY, textX: -start * (width - text.width) / 2, logo: { side, x: start * (width - side) / 2, y: 0 } };
}
/** A logo alone: the box is measured in sides of the logo, and the text padding every box gets is taken off again. */
const LOGO_BOX: TextBox = { lines: [], width: 1 + 2 * LOGO_ALONE_PAD - 2 * PAD_X_EM, height: 1 + 2 * LOGO_ALONE_PAD - 2 * PAD_Y_EM, midY: 0, logo: { side: 1, x: 0, y: 0 } };

/** Corners of the logo of a box, turned by quarter turns so its top is as near to the top of the screen as the roof's edges allow. */
export function logoQuadFor(box: TextBox, font: number, center: Pt, b: Pt, basis: ScreenBasis): RoofLabelLayout['logo'] {
  if (!box.logo) return undefined;
  const side = box.logo.side * font; const up = upOf(b);
  const x = center[0] + (box.logo.x * b[0] - box.logo.y * up[0]) * font; const y = center[1] + (box.logo.x * b[1] - box.logo.y * up[1]) * font;
  const turns: Pt[] = [b, [-b[1], b[0]], [-b[0], -b[1]], [b[1], -b[0]]];
  const right = (v: Pt) => basis.right[0] * v[0] + basis.right[1] * v[1];
  const a = turns.reduce((best, v) => right(v) > right(best) + 1e-9 ? v : best); const u = upOf(a); const h = side / 2;
  const corner = (p: number, q: number): Pt => [x + p * a[0] + q * u[0], y + p * a[1] + q * u[1]];
  return { url: '', side, quad: [corner(-h, h), corner(h, h), corner(h, -h), corner(-h, -h)] };
}

/** Ink quads of a text box of font size `font` centred at `center` with baseline direction b (plan units). */
export function roofLinesFor(box: TextBox, font: number, center: Pt, b: Pt): RoofLine[] {
  const u = upOf(b); const shift = (box.textX ?? 0) * font;
  return box.lines.map(line => {
    const half = line.metrics.width * line.scale * font / 2;
    const top = (line.baseline - box.midY - line.metrics.ascent * line.scale) * font; const bottom = (line.baseline - box.midY + line.metrics.descent * line.scale) * font;
    // Frame: +u along the baseline, +v down the page; the down direction is the opposite of upOf(b).
    const corner = (x: number, v: number): Pt => [center[0] + (x + shift) * b[0] - v * u[0], center[1] + (x + shift) * b[1] - v * u[1]];
    return { text: line.text, dir: line.dir, quad: [corner(-half, top), corner(half, top), corner(half, bottom), corner(-half, bottom)] };
  });
}

/** Word-boundary split into n lines minimising the widest line (logical order, so Arabic wraps correctly too). */
export function wrapWords(words: string[], n: number, widthOf: (text: string) => number): string[] {
  if (n <= 1 || words.length <= 1) return [words.join(' ')];
  const count = Math.min(n, words.length);
  const prefix = (from: number, to: number) => words.slice(from, to).join(' ');
  const memo = new Map<string, { cost: number; cuts: number[] }>();
  const solve = (from: number, lines: number): { cost: number; cuts: number[] } => {
    const key = `${from}|${lines}`; const hit = memo.get(key); if (hit) return hit;
    let result: { cost: number; cuts: number[] };
    if (lines === 1) result = { cost: widthOf(prefix(from, words.length)), cuts: [] };
    else {
      result = { cost: Infinity, cuts: [] };
      for (let cut = from + 1; cut <= words.length - (lines - 1); cut++) {
        const rest = solve(cut, lines - 1); const cost = Math.max(widthOf(prefix(from, cut)), rest.cost);
        if (cost < result.cost - 1e-9) result = { cost, cuts: [cut, ...rest.cuts] };
      }
    }
    memo.set(key, result); return result;
  };
  const { cuts } = solve(0, count);
  const bounds = [0, ...cuts, words.length];
  return bounds.slice(1).map((end, i) => prefix(bounds[i], end));
}

interface Candidate { mode: RoofLabelMode; box: TextBox; lineCount: number }
interface Fit { candidate: Candidate; rotated: boolean; font: number; orient: number }

// ---------------------------------------------------------------- layout

/**
 * Lays out one block. Candidates: name on 1..3 lines, the same plus a code line, code alone. Each gets the largest font
 * (up to maxFontPlan) at which its padded box fits the free area in either orientation; the winner is the richest layout
 * within 8% of the best font, and a font below the legibility minimum disqualifies a candidate.
 */
export function layoutRoofLabel(input: RoofLabelInput, measure: MeasureLine, options: LayoutOptions): RoofLabelLayout {
  const { polygon, dir } = input;
  const none = (): RoofLabelLayout => ({ id: input.id, mode: 'none', lines: [], fontPlan: 0, emPx: 0, center: polygon[0], baseline: [1, 0], rotated: false });
  if (polygon.length < 3 || input.hidden && !input.logo) return none();
  const angle = dominantAngle(polygon);
  const blockers = blockersFor(input.id, polygon, input.top, options);
  const grid = buildGrid(polygon, angle, blockers);
  const baselines: Pt[] = [readable(options.basis, [Math.cos(angle), Math.sin(angle)]), readable(options.basis, [-Math.sin(angle), Math.cos(angle)])];
  const steepOf = (b: Pt) => Math.abs(options.basis.up[0] * b[0] + options.basis.up[1] * b[1]) > Math.abs(options.basis.right[0] * b[0] + options.basis.right[1] * b[1]) * STEEP_TAN;
  // Both edge directions read as vertical on screen: also try text along the screen's horizontal, on its own grid.
  const orients: { grid: Grid; b: Pt; rotated: boolean; steep: boolean }[] = [{ grid, b: baselines[0], rotated: false, steep: steepOf(baselines[0]) }, { grid, b: baselines[1], rotated: true, steep: steepOf(baselines[1]) }];
  if (orients[0].steep && orients[1].steep) {
    const flat = readable(options.basis, [options.basis.right[0], options.basis.right[1]]);
    orients.push({ grid: buildGrid(polygon, Math.atan2(flat[1], flat[0]), blockers), b: flat, rotated: false, steep: false });
  }
  const eMinAt = (scale: number) => orients.map(o => options.minEmPx * scale / (options.pxPerPlan * axisScale(options.basis, o.b)));
  let eMin = eMinAt(1);
  // Size choice scales the cap; a smaller cap never drops below the legibility minimum (or the unscaled cap if that is lower).
  let eMax = Math.max(options.maxFontPlan * ROOF_SIZE_FACTOR[input.size ?? 'normal'] * (input.textScale ?? 1), Math.min(options.maxFontPlan, Math.max(...eMin)));
  const choice = input.content;

  const name = choice === 'code' ? '' : input.hidden ? '' : input.name.trim(); const code = input.hidden ? '' : input.code.trim();
  const candidates: Candidate[] = [];
  if (name) {
    const words = name.split(/\s+/);
    const wordWidth = new Map<string, number>();
    const widthOf = (text: string) => { let w = wordWidth.get(text); if (w === undefined) { w = measure(text, dir).width; wordWidth.set(text, w); } return w; };
    const seen = new Set<string>();
    for (let n = 1; n <= Math.min(MAX_LINES, words.length); n++) {
      const split = wrapWords(words, n, widthOf);
      const key = split.join('\n'); if (seen.has(key)) continue; seen.add(key);
      const parts = split.map(text => ({ text, dir, scale: 1 }));
      candidates.push({ mode: split.length === 1 ? 'name' : 'wrapped', box: boxOf(parts, measure), lineCount: split.length });
      if (code && choice !== 'name') candidates.push({ mode: 'name-code', box: boxOf([...parts, { text: code, dir: input.codeDir ?? 'ltr', scale: CODE_SCALE }], measure), lineCount: split.length });
    }
  }
  const codeCandidate: Candidate | null = code ? { mode: 'code', box: boxOf([{ text: code, dir: input.codeDir ?? 'ltr', scale: 1 }], measure), lineCount: 1 } : null;

  // Largest font at which a candidate fits, per orientation. Text that reads horizontally wins; a steep (vertical-looking) orientation
  // is used only when it is at least STEEP_GAIN times larger. Among flat ones the dominant edge wins unless another is clearly larger.
  const fitCandidate = (candidate: Candidate): Fit | null => {
    const w = candidate.box.width + 2 * PAD_X_EM; const h = candidate.box.height + 2 * PAD_Y_EM;
    let flat: Fit | null = null; let steep: Fit | null = null;
    orients.forEach((o, index) => {
      const g = o.grid; const lo = eMin[index]; const gw = o.rotated ? h : w; const gh = o.rotated ? w : h;
      const limit = Math.min(eMax, g.nx * g.csx / gw, g.ny * g.csy / gh);
      if (limit < lo) return;
      let font: number;
      if (fitsAnywhere(g, gw * limit, gh * limit)) font = limit;
      else if (!fitsAnywhere(g, gw * lo, gh * lo)) return;
      else { let a = lo; let b = limit; for (let i = 0; i < 8; i++) { const mid = (a + b) / 2; if (fitsAnywhere(g, gw * mid, gh * mid)) a = mid; else b = mid; } font = a; }
      const fit: Fit = { candidate, rotated: o.rotated, font, orient: index };
      if (o.steep) { if (!steep || font > steep.font) steep = fit; } else if (!flat || font > flat.font * 1.25) flat = fit;
    });
    if (steep && (!flat || (steep as Fit).font >= (flat as Fit).font * STEEP_GAIN)) return steep;
    return flat;
  };

  const place = (fit: Fit): RoofLabelLayout | null => {
    const { box, mode } = fit.candidate;
    let font = fit.font;
    const o = orients[fit.orient]; const g = o.grid; const b = o.b;
    for (let attempt = 0; attempt < 12 && font >= eMin[fit.orient] - 1e-12; attempt++, font *= .96) {
      const w = (box.width + 2 * PAD_X_EM) * font; const h = (box.height + 2 * PAD_Y_EM) * font;
      const spot = nearestPlacement(g, fit.rotated ? h : w, fit.rotated ? w : h);
      if (!spot) continue;
      const toPlan = (p: Pt): Pt => [p[0] * g.cos - p[1] * g.sin, p[0] * g.sin + p[1] * g.cos];
      // The grid snaps to cells; slide the box toward the free area's centre as far as the exact polygon allows (and no other roof is touched).
      const wanted: Pt = [g.x0 + g.target[0] * g.csx, g.y0 + g.target[1] * g.csy];
      const halfW = (fit.rotated ? h : w) / 2; const halfH = (fit.rotated ? w : h) / 2;
      const boxAt = (p: Pt) => { const quad = [[p[0] - halfW, p[1] - halfH], [p[0] + halfW, p[1] - halfH], [p[0] + halfW, p[1] + halfH], [p[0] - halfW, p[1] + halfH]].map(c => toPlan([c[0], c[1]])); return quadInsidePolygon(quad, polygon) && !blockers.some(poly => quadOverlapsPolygon(quad, poly)); };
      let moved = spot;
      if (boxAt(spot)) {
        let lo = 0; let hi = 1; const at = (t: number): Pt => [spot[0] + (wanted[0] - spot[0]) * t, spot[1] + (wanted[1] - spot[1]) * t];
        if (boxAt(at(1))) lo = 1; else for (let i = 0; i < 7; i++) { const mid = (lo + hi) / 2; if (boxAt(at(mid))) lo = mid; else hi = mid; }
        moved = at(lo);
      }
      const center = toPlan(moved);
      const lines = roofLinesFor(box, font, center, b);
      const logo = logoQuadFor(box, font, center, b, options.basis);
      if (![...lines.map(line => line.quad), ...(logo ? [logo.quad] : [])].every(quad => quadInsidePolygon(quad, polygon) && !blockers.some(poly => quadOverlapsPolygon(quad, poly)))) continue;
      const emPx = font * options.pxPerPlan * axisScale(options.basis, b);
      return { id: input.id, mode, lines, fontPlan: font, emPx, center, baseline: b, rotated: fit.rotated, ...(logo ? { logo: { ...logo, url: input.logo! } } : {}) };
    }
    return null;
  };

  const ranked = (list: Fit[]) => {
    if (!list.length) return [];
    const top = Math.max(...list.map(fit => fit.font));
    const rank = (fit: Fit) => fit.candidate.lineCount * 2 + (fit.candidate.mode === 'name-code' ? 0 : 1);
    const close = list.filter(fit => fit.font >= top * .92).sort((a, b) => rank(a) - rank(b));
    return [...close, ...list.filter(fit => !close.includes(fit)).sort((a, b) => b.font - a.font)];
  };
  // D130: a block with a logo tries logo and name, then the logo alone, then goes on as if it had none. A text the staff asked for, and "Coming soon", never give way to a logo.
  if (input.logo) {
    const minEm = eMin; const maxEm = eMax;
    const atLeast = (px: number) => orients.map(o => px / (options.pxPerPlan * axisScale(options.basis, o.b)));
    // Among the arrangements that fit, the largest logo and name together (logo side times name size); a name that runs up the roof only when it is clearly larger.
    const worth = (fit: Fit) => fit.candidate.box.logo!.side * fit.font ** 2 / (orients[fit.orient].steep ? STEEP_GAIN ** 2 : 1);
    const texts = [...candidates, ...(candidates.length || !codeCandidate ? [] : [codeCandidate])].filter(item => choice === 'both' && code ? item.mode === 'name-code' : item.mode !== 'name-code');
    const together = (logoPx: number, namePx: number): RoofLabelLayout | null => {
      eMin = atLeast(namePx);
      const pairs = texts.flatMap(item => LOGO_SIDES_EM.flatMap(side => (['above', 'start'] as const).map(where => fitCandidate({ ...item, box: withLogo(item.box, side, where, dir) }))))
        .filter((fit): fit is Fit => !!fit && fit.candidate.box.logo!.side * fit.font * options.pxPerPlan * axisScale(options.basis, orients[fit.orient].b) >= logoPx)
        .sort((a, b) => worth(b) - worth(a) || a.candidate.lineCount - b.candidate.lineCount);
      const layout = pairs.reduce<RoofLabelLayout | null>((found, fit) => found ?? place(fit), null);
      eMin = minEm; return layout;
    };
    const alone = (px: number): RoofLabelLayout | null => {
      if ((choice || input.keepName) && !input.hidden) return null;
      eMin = atLeast(px); eMax = Math.max(maxEm * LOGO_SIDES_EM[0], ...eMin);
      const fit = fitCandidate({ mode: 'logo', box: LOGO_BOX, lineCount: 1 }); const layout = fit && place(fit);
      eMin = minEm; eMax = maxEm;
      return layout && { ...layout, rotated: false };
    };
    const shared = together(LOGO_MIN_PX, NAME_BESIDE_LOGO_MIN_PX) ?? alone(LOGO_MIN_PX) ?? together(LOGO_SMALL_PX, NAME_SMALL_PX);
    if (shared) return shared;
    const text = textAlone();
    return text.emPx < NAME_BESIDE_LOGO_MIN_PX ? alone(LOGO_SMALL_PX) ?? text : text;
  }
  return textAlone();

  function textAlone(): RoofLabelLayout {
    // Stages (D022): automatic = every name layout; 'name' = name layouts without code; 'both' = name+code, then name alone; each then code alone.
    // D041: the room name always wins over the code; only a block whose name cannot fit even at the smallest relaxed size (or that has no name) shows the code.
    for (const scale of NAME_MIN_SCALES) {
      eMin = eMinAt(scale);
      const names = candidates.map(fitCandidate).filter((fit): fit is Fit => fit !== null);
      const stages = choice === 'both' ? [names.filter(fit => fit.candidate.mode === 'name-code'), names.filter(fit => fit.candidate.mode !== 'name-code')] : [names];
      for (const stage of stages) for (const fit of ranked(stage)) { const layout = place(fit); if (layout) return layout; }
      if (!candidates.length) break;
    }
    // D041: a block that has a name never shows its code instead of it.
    for (const scale of codeCandidate && !candidates.length ? NAME_MIN_SCALES : []) {
      eMin = eMinAt(scale);
      const codeFit = fitCandidate(codeCandidate!);
      if (codeFit) { const layout = place(codeFit); if (layout) return layout; }
    }
    return none();
  }
}

export function layoutRoofLabels(inputs: readonly RoofLabelInput[], measure: MeasureLine, options: LayoutOptions): RoofLabelLayout[] {
  return inputs.map(input => layoutRoofLabel(input, measure, options));
}

/** Font size in plan units whose smaller-axis em is emPx on screen at pxPerPlan (axis-aligned text). */
export function fontLimitPlan(basis: ScreenBasis, pxPerPlan: number, emPx: number): number {
  return emPx / (pxPerPlan * axisScale(basis, [1, 0]));
}
