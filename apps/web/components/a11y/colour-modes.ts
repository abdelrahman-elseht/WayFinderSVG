// Owns: colour maths for the accessibility modes: the colour-vision (daltonize) and monochrome matrices, hex remapping, the dark and
// yellow-on-black map palettes, and the SVG filter markup for the DOM UI. Loaded lazily, only when a contrast or colour mode is on.
// Does not own: which mode is on (settings-model.ts, a11y-store.ts), the default palette (../palette.ts) or the CSS that applies the filter (a11y-modes.css).
// Map colours are swapped in JS (no GPU filter on the 3D canvas); the DOM UI uses one SVG filter per element, never the canvas.
// These remaps are an aid, not a cure: they shift colour differences into channels the viewer can see (research note: they do not restore normal colour vision).
// Tests: tests/unit/a11y-colour-modes.test.ts
import { mapPalette } from '../palette';
import type { ColourMode, ContrastMode } from './settings-model';

export type Matrix3 = readonly [readonly [number, number, number], readonly [number, number, number], readonly [number, number, number]];
export type MapPalette = { [K in keyof typeof mapPalette]: string };
export interface MapTheme { key: string; palette: MapPalette; /** Remaps a roof or block colour. Identity for the default theme. */ color: (hex: string) => string }

/** Machado, Oliveira and Fernandes 2009 simulation matrices, severity 1, linear RGB. */
const SIMULATE: Record<'protanopia' | 'deuteranopia' | 'tritanopia', Matrix3> = {
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
/** Where the part of a colour the viewer cannot tell apart is moved to: red error into green and blue; blue error into red and green. */
const SHIFT: Record<'protanopia' | 'deuteranopia' | 'tritanopia', Matrix3> = {
  protanopia: [[0, 0, 0], [0.7, 1, 0], [0.7, 0, 1]],
  deuteranopia: [[0, 0, 0], [0.7, 1, 0], [0.7, 0, 1]],
  tritanopia: [[1, 0, 0.7], [0, 1, 0.7], [0, 0, 0]],
};
const LUMA = [0.2126, 0.7152, 0.0722] as const;
const mul = (a: Matrix3, b: Matrix3): Matrix3 => a.map((_, r) => [0, 1, 2].map(c => a[r][0] * b[0][c] + a[r][1] * b[1][c] + a[r][2] * b[2][c])) as unknown as Matrix3;
const sub = (a: Matrix3, b: Matrix3): Matrix3 => a.map((row, r) => row.map((v, c) => v - b[r][c])) as unknown as Matrix3;
const add = (a: Matrix3, b: Matrix3): Matrix3 => a.map((row, r) => row.map((v, c) => v + b[r][c])) as unknown as Matrix3;
const IDENTITY: Matrix3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

/** Linear-RGB matrix for a colour mode, or null for the default mode. Daltonize: C' = C + Shift (C - Simulate(C)). */
export function colourMatrix(mode: ColourMode): Matrix3 | null {
  if (mode === 'default') return null;
  if (mode === 'monochrome') return [[...LUMA], [...LUMA], [...LUMA]] as unknown as Matrix3;
  return add(IDENTITY, mul(SHIFT[mode], sub(IDENTITY, SIMULATE[mode])));
}

const toLinear = (v: number) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const fromLinear = (v: number) => { const c = Math.min(1, Math.max(0, v)); return Math.round((c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055) * 255); };
const parse = (hex: string): [number, number, number] => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const format = (rgb: readonly number[]) => `#${rgb.map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
export function applyMatrix(hex: string, matrix: Matrix3): string {
  const lin = parse(hex).map(toLinear);
  return format(matrix.map(row => fromLinear(row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2])));
}

// --- Palettes ------------------------------------------------------------------------------------------------------------------------
function hslOf([r, g, b]: [number, number, number]): [number, number, number] {
  const [x, y, z] = [r / 255, g / 255, b / 255]; const max = Math.max(x, y, z), min = Math.min(x, y, z), l = (max + min) / 2, d = max - min;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === x ? ((y - z) / d + 6) % 6 : max === y ? (z - x) / d + 2 : (x - y) / d + 4;
  return [h * 60, s, l];
}
function hexOfHsl(h: number, s: number, l: number): string {
  const k = (n: number) => (n + h / 30) % 12; const a = s * Math.min(l, 1 - l);
  return format([0, 8, 4].map(n => Math.round((l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))) * 255)));
}
/** Dark theme roof: keeps the hue, flips light to dark in a narrow band so category differences stay visible against the dark backdrop. */
const darkRoof = (hex: string) => { const [h, s, l] = hslOf(parse(hex)); return hexOfHsl(h, Math.min(0.45, s * 0.6), 0.34 - 0.12 * l); };

export const DARK_PALETTE: MapPalette = {
  backing: '#0E141A', ink: '#E6EDF3', hover: '#3F5A70', selection: '#2F6FD6', selectionSide: '#1D4A94', candidate: '#E3B341',
  candidateSelected: '#E6EDF3', route: '#4FD1C5', routeDestination: '#FFD166', routeUnderlay: '#0B0F14',
  endpointUnderlay: '#0B0F14', door: '#9FA8FF', doorSelected: '#C5CAE9',
  floor: '#1A222B', floorEdge: '#7C8B9A', floorSide: '#3A4653', floorClosed: '#2C3641', floorVoid: '#05080B', paving: '#24262A', grass: '#1C3324', treeCrown: '#2F5B3D', treeTrunk: '#4A3B2F',
};
export const YELLOW_PALETTE: MapPalette = {
  backing: '#000000', ink: '#FFE600', hover: '#4D4400', selection: '#6B5E00', selectionSide: '#3F3700', candidate: '#FFE600',
  candidateSelected: '#FFFFFF', route: '#FFE600', routeDestination: '#FFFFFF', routeUnderlay: '#000000',
  endpointUnderlay: '#000000', door: '#FFD400', doorSelected: '#FFF3A0',
  floor: '#0D0D0D', floorEdge: '#8C7E00', floorSide: '#4D4400', floorClosed: '#333333', floorVoid: '#000000', paving: '#0D0D0D', grass: '#1C1C08', treeCrown: '#3A3608', treeTrunk: '#2A2600',
};
const YELLOW_ROOF = '#1F1F1F';

const cache = new Map<string, MapTheme>();
const DEFAULT_THEME: MapTheme = { key: 'default|default', palette: mapPalette, color: hex => hex };
export function mapThemeFor(contrast: ContrastMode, colour: ColourMode): MapTheme {
  const key = `${contrast}|${colour}`;
  if (key === DEFAULT_THEME.key) return DEFAULT_THEME;
  const hit = cache.get(key); if (hit) return hit;
  // High contrast uses the existing forced-colors palette path in FloorMap, so only the base palette is kept here.
  const basePalette: MapPalette = contrast === 'dark' ? DARK_PALETTE : contrast === 'yellow' ? YELLOW_PALETTE : mapPalette;
  const baseColor = contrast === 'dark' ? darkRoof : contrast === 'yellow' ? () => YELLOW_ROOF : (hex: string) => hex;
  const matrix = colourMatrix(colour);
  const theme: MapTheme = {
    key,
    palette: matrix ? Object.fromEntries(Object.entries(basePalette).map(([name, hex]) => [name, applyMatrix(hex, matrix)])) as MapPalette : basePalette,
    color: matrix ? hex => applyMatrix(baseColor(hex), matrix) : baseColor,
  };
  cache.set(key, theme);
  return theme;
}

// --- DOM filter ----------------------------------------------------------------------------------------------------------------------
/** feColorMatrix wants rows of "r g b a offset": the 3x3 matrix is padded with a zero alpha column and a zero offset. */
export function feMatrixValues(m: Matrix3): string {
  return `${m.map(r => `${r.map(v => +v.toFixed(5)).join(' ')} 0 0`).join(' ')} 0 0 0 1 0`;
}
const DARK_MATRIX = '-0.9 0 0 0 0.95 0 -0.9 0 0 0.95 0 0 -0.9 0 0.95 0 0 0 1 0';
const yellowMatrix = `${[0, 1].map(() => `${LUMA.map(v => -v).join(' ')} 0 1`).join(' ')} 0 0 0 0 0 0 0 0 1 0`;

/** Primitives for the DOM filter `a11y-dom`: dark and yellow modes first (sRGB), then a colour mode (linear RGB). High contrast is pure CSS. Null when no filter is needed. */
export function domFilterMarkup(contrast: ContrastMode, colour: ColourMode): string | null {
  const parts: string[] = [];
  if (contrast === 'dark') parts.push(`<feColorMatrix color-interpolation-filters="sRGB" type="matrix" values="${DARK_MATRIX}"/><feColorMatrix color-interpolation-filters="sRGB" type="hueRotate" values="180"/>`);
  if (contrast === 'yellow') parts.push(`<feColorMatrix color-interpolation-filters="sRGB" type="matrix" values="${yellowMatrix}"/>`);
  const matrix = colourMatrix(colour);
  if (matrix) parts.push(`<feColorMatrix color-interpolation-filters="linearRGB" type="matrix" values="${feMatrixValues(matrix)}"/>`);
  return parts.length ? `<filter id="a11y-dom" x="0" y="0" width="100%" height="100%">${parts.join('')}</filter>` : null;
}
