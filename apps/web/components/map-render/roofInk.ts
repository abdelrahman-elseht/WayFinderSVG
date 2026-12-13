// Owns: WCAG contrast maths and the choice of roof-text ink colour for a given roof colour.
// Does not own: roof colours (../palette.ts, CMS block colours) or text layout (roofTextLayout.ts).
import { mapPalette } from '../palette';

export const MIN_TEXT_CONTRAST = 4.5;
const channel = (v: number) => { const s = v / 255; return s <= .03928 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4; };
export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return .2126 * channel((n >> 16) & 255) + .7152 * channel((n >> 8) & 255) + .0722 * channel(n & 255);
}
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + .05) / (lo + .05);
}
/** Brand navy first, then white, then black; the first with contrast >= 4.5, else the best of the three. */
const INKS = [mapPalette.ink, '#FFFFFF', '#000000'] as const;
export function roofInk(roofColor: string): string {
  for (const ink of INKS) if (contrastRatio(ink, roofColor) >= MIN_TEXT_CONTRAST) return ink;
  return [...INKS].sort((a, b) => contrastRatio(b, roofColor) - contrastRatio(a, roofColor))[0];
}

export interface RoofTextContrast { normal: number; hover: number; selected: number; min: number; /** States below 4.5:1, in the order roof, hover, selected. */ failing: ('roof' | 'hover' | 'selected')[]; warn: boolean }
/** Contrast of a custom text colour on the room's roof and on the hover and selected roof colours (CMS warning, never blocks saving). */
export function roofTextContrast(textColor: string, roofColor: string): RoofTextContrast {
  const normal = contrastRatio(textColor, roofColor); const hover = contrastRatio(textColor, mapPalette.hover); const selected = contrastRatio(textColor, mapPalette.selection);
  const min = Math.min(normal, hover, selected);
  const failing = ([['roof', normal], ['hover', hover], ['selected', selected]] as const).filter(([, value]) => value < MIN_TEXT_CONTRAST).map(([state]) => state);
  // Note: no single colour reaches 4.5:1 on both a pale roof and the dark selected roof, so a custom colour usually warns for 'selected'.
  return { normal, hover, selected, min, failing, warn: failing.length > 0 };
}
