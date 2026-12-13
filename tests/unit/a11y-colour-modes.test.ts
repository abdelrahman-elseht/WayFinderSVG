import { describe, expect, it } from 'vitest';
import { applyMatrix, colourMatrix, domFilterMarkup, feMatrixValues, mapThemeFor, DARK_PALETTE, YELLOW_PALETTE } from '../../apps/web/components/a11y/colour-modes';
import { contrastRatio, luminance } from '../../apps/web/components/map-render/roofInk';
import { mapPalette } from '../../apps/web/components/palette';

const channels = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

describe('colour matrices', () => {
  it('has no matrix for the default mode and one for each other mode', () => {
    expect(colourMatrix('default')).toBeNull();
    for (const mode of ['protanopia', 'deuteranopia', 'tritanopia', 'monochrome'] as const) expect(colourMatrix(mode)).not.toBeNull();
  });
  it('keeps white, black and greys unchanged in the three colour-vision modes (each row sums to 1)', () => {
    for (const mode of ['protanopia', 'deuteranopia', 'tritanopia'] as const) {
      const m = colourMatrix(mode)!;
      m.forEach(row => expect(row[0] + row[1] + row[2]).toBeCloseTo(1, 4));
      for (const grey of ['#FFFFFF', '#000000', '#808080']) expect(applyMatrix(grey, m)).toBe(grey);
    }
  });
  it('moves a pure red and a pure green to different colours in the red-green modes', () => {
    for (const mode of ['protanopia', 'deuteranopia'] as const) {
      const m = colourMatrix(mode)!;
      expect(applyMatrix('#FF0000', m)).not.toBe('#FF0000');
      expect(applyMatrix('#00FF00', m)).not.toBe('#00FF00');
    }
    expect(applyMatrix('#0000FF', colourMatrix('tritanopia')!)).not.toBe('#0000FF');
  });
  it('monochrome gives equal channels and keeps luminance', () => {
    const m = colourMatrix('monochrome')!;
    for (const hex of ['#006E70', '#765300', '#FF0000', '#3949AB']) {
      const [r, g, b] = channels(applyMatrix(hex, m));
      expect(Math.abs(r - g)).toBeLessThanOrEqual(1); expect(Math.abs(g - b)).toBeLessThanOrEqual(1);
      expect(luminance(applyMatrix(hex, m))).toBeCloseTo(luminance(hex), 1);
    }
  });
  it('writes feColorMatrix values as 4 rows of 5', () => {
    expect(feMatrixValues(colourMatrix('protanopia')!).split(' ')).toHaveLength(20);
  });
});

describe('map themes', () => {
  it('default theme is the shipped palette, by identity (no extra work when everything is off)', () => {
    const theme = mapThemeFor('default', 'default');
    expect(theme.palette).toBe(mapPalette); expect(theme.color('#D9ECE9')).toBe('#D9ECE9'); expect(theme.inkInvert).toBe(false);
  });
  it('caches themes', () => { expect(mapThemeFor('dark', 'protanopia')).toBe(mapThemeFor('dark', 'protanopia')); });
  it('dark and yellow themes have dark roofs, light drawing ink and a legible selected roof with white text', () => {
    for (const contrast of ['dark', 'yellow'] as const) {
      const theme = mapThemeFor(contrast, 'default');
      expect(theme.inkInvert).toBe(true);
      expect(luminance(theme.color('#E9DDBF'))).toBeLessThan(0.15);
      const palette = contrast === 'dark' ? DARK_PALETTE : YELLOW_PALETTE;
      expect(contrastRatio('#FFFFFF', palette.selection)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(palette.route, palette.backing)).toBeGreaterThanOrEqual(7);
      expect(contrastRatio(palette.door, palette.backing)).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('a colour mode remaps every palette entry and every roof colour', () => {
    const theme = mapThemeFor('default', 'deuteranopia');
    expect(theme.palette.route).not.toBe(mapPalette.route);
    expect(Object.keys(theme.palette)).toEqual(Object.keys(mapPalette));
    expect(theme.color('#D9ECE9')).not.toBe('#D9ECE9');
  });
  it('is a pure remap: the route stays distinct from the roofs in every colour mode (>= 3:1 non-text contrast against the backing)', () => {
    for (const mode of ['protanopia', 'deuteranopia', 'tritanopia', 'monochrome'] as const) {
      const theme = mapThemeFor('default', mode);
      expect(contrastRatio(theme.palette.route, theme.palette.backing)).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('DOM filter markup', () => {
  it('is null when no filter is needed (default and high contrast are CSS only)', () => {
    expect(domFilterMarkup('default', 'default')).toBeNull(); expect(domFilterMarkup('high', 'default')).toBeNull();
  });
  it('builds one filter with the id the CSS uses', () => {
    for (const [c, k] of [['dark', 'default'], ['yellow', 'default'], ['default', 'tritanopia'], ['dark', 'monochrome']] as const) {
      const markup = domFilterMarkup(c, k)!;
      expect(markup).toContain('id="a11y-dom"'); expect(markup).toContain('feColorMatrix');
    }
    expect(domFilterMarkup('dark', 'monochrome')!.match(/<feColorMatrix/g)!.length).toBeGreaterThanOrEqual(3);
  });
  it('every matrix attribute has 20 numbers', () => {
    for (const [c, k] of [['yellow', 'default'], ['default', 'protanopia']] as const) {
      const values = domFilterMarkup(c, k)!.match(/type="matrix" values="([^"]+)"/)![1].split(' ');
      expect(values).toHaveLength(20); values.forEach(v => expect(Number.isFinite(Number(v))).toBe(true));
    }
  });
});
