import { describe, expect, it } from 'vitest';
import { categoryColors, mapPalette } from '../../apps/web/components/palette';
import { contrastRatio, MIN_TEXT_CONTRAST, roofInk, roofInkForState, roofTextContrast } from '../../apps/web/components/map-render/roofInk';

describe('roof text ink', () => {
  const roofs = { ...categoryColors, hover: mapPalette.hover, selection: mapPalette.selection };
  it.each(Object.entries(roofs))('reaches WCAG 4.5:1 on the %s roof', (_name, color) => {
    expect(contrastRatio(roofInk(color), color)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
  });
  it('uses brand navy on pale roofs, white on the dark selected roof', () => {
    expect(roofInk(categoryColors.classroom)).toBe(mapPalette.ink);
    expect(roofInk(mapPalette.selection)).toBe('#FFFFFF');
  });
  it('still passes for arbitrary CMS block colours (dark, mid, saturated)', () => {
    for (const color of ['#101820', '#808080', '#E4572E', '#2E86AB', '#FFD166']) expect(contrastRatio(roofInk(color), color)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
  });
  it('computes known ratios', () => { expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5); });
});

describe('roof ink per state (D022)', () => {
  const custom = '#8B0000'; const pale = categoryColors.classroom;
  it('selected roof text is white whatever the custom colour', () => {
    expect(roofInkForState('selected', pale, custom)).toBe('#FFFFFF');
    expect(roofInkForState('selected', pale)).toBe('#FFFFFF');
  });
  it('custom colour applies to the normal and hover roofs', () => {
    expect(roofInkForState('normal', pale, custom)).toBe(custom);
    expect(roofInkForState('hover', pale, custom)).toBe(custom);
  });
  it('automatic ink on the selected roof reaches 4.5:1', () => {
    expect(contrastRatio(roofInkForState('selected', pale), mapPalette.selection)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    expect(roofInkForState('normal', pale)).toBe(roofInk(pale));
    expect(roofInkForState('hover', pale)).toBe(roofInk(mapPalette.hover));
  });
});

describe('custom text colour contrast warning', () => {
  it('reports ratios on the roof and hover roof only and warns below 4.5:1', () => {
    const pale = categoryColors.classroom;
    const low = roofTextContrast('#CCCCCC', pale);
    expect(Object.keys(low).sort()).toEqual(['failing', 'hover', 'min', 'normal', 'warn']);
    expect(low.warn).toBe(true); expect(low.min).toBeLessThan(MIN_TEXT_CONTRAST);
    expect(low.normal).toBeCloseTo(contrastRatio('#CCCCCC', pale), 6);
    expect(low.hover).toBeCloseTo(contrastRatio('#CCCCCC', mapPalette.hover), 6);
  });
  it('a colour that is good on the roof and hover roof does not warn (selected is always white)', () => {
    const result = roofTextContrast(mapPalette.ink, categoryColors.classroom);
    expect(result.normal).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST); expect(result.warn).toBe(false); expect(result.failing).toEqual([]);
  });
  it('names the failing states', () => {
    expect(roofTextContrast('#000000', '#FFFFFF').normal).toBeCloseTo(21, 5);
    expect(roofTextContrast('#CCCCCC', categoryColors.classroom).failing).toEqual(['roof', 'hover']);
  });
});
