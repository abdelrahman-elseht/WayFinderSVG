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

/** Roof text on a selected roof is always white (D022); a custom CMS colour applies to the normal and hover roofs only. */
export const SELECTED_ROOF_INK = '#FFFFFF';
export type RoofInkState = 'normal' | 'hover' | 'selected';
/** `hoverColor` is the hover roof of the active map theme (the default palette's unless a contrast mode swaps it). */
export function roofInkForState(state: RoofInkState, roofColor: string, customInk?: string, hoverColor: string = mapPalette.hover): string {
  if (state === 'selected') return SELECTED_ROOF_INK;
  if (customInk) return customInk;
  return roofInk(state === 'hover' ? hoverColor : roofColor);
}

export interface RoofTextContrast { normal: number; hover: number; min: number; /** States below 4.5:1, in the order roof, hover. */ failing: ('roof' | 'hover')[]; warn: boolean }
/** Contrast of a custom text colour on the room's roof and the hover roof (CMS warning, never blocks saving). The selected roof is not checked: its text is always white. */
export function roofTextContrast(textColor: string, roofColor: string): RoofTextContrast {
  const normal = contrastRatio(textColor, roofColor); const hover = contrastRatio(textColor, mapPalette.hover);
  const failing = ([['roof', normal], ['hover', hover]] as const).filter(([, value]) => value < MIN_TEXT_CONTRAST).map(([state]) => state);
  return { normal, hover, min: Math.min(normal, hover), failing, warn: failing.length > 0 };
}
