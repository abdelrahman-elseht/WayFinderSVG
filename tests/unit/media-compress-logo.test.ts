// Ownership: the pure parts of the shop logo slot (lib/media-compress, D090): where the logo sits in its square, when it replaces the original, and the
// score that sees transparency. The encoders themselves need a browser.
import { describe, expect, it } from 'vitest';
import { LOGO_SLOT } from '../../apps/web/lib/media-compress/constants';
import { fitLogo, replacesLogo } from '../../apps/web/lib/media-compress/plan';
import { structuralSimilarity, transparentSimilarity, type Pixels } from '../../apps/web/lib/media-compress/ssim';

/** A neutral sample mark (black square on transparent pixels), not anyone's logo. */
function sampleMark(size: number, alphaOf: (x: number, y: number) => number): Pixels {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) data[(y * size + x) * 4 + 3] = alphaOf(x, y);
  return { width: size, height: size, data };
}

describe('shop logo slot', () => {
  it('is large enough for the biggest box that shows it: a 72 px badge at the 2.4 maximum card zoom', () => {
    expect(LOGO_SLOT.side).toBeGreaterThanOrEqual(Math.ceil(72 * 2.4));
    expect(LOGO_SLOT.rescueCap).toBeGreaterThan(LOGO_SLOT.cap);
  });
  it('shows the whole logo in a square, centred, never cropped or enlarged', () => {
    expect(fitLogo(1000, 1000, 192)).toEqual({ side: 192, x: 0, y: 0, width: 192, height: 192 });
    expect(fitLogo(800, 200, 192)).toEqual({ side: 192, x: 0, y: 72, width: 192, height: 48 });
    expect(fitLogo(200, 800, 192)).toEqual({ side: 192, x: 72, y: 0, width: 48, height: 192 });
    expect(fitLogo(100, 40, 192)).toEqual({ side: 100, x: 0, y: 30, width: 100, height: 40 });
    expect(fitLogo(10000, 3, 192).height).toBe(1);
    expect(() => fitLogo(0, 10, 192)).toThrow();
  });
  it('replaces a huge flat original even when that file is smaller, and otherwise only a larger one', () => {
    expect(replacesLogo({ width: 4000, height: 4000, bytes: 2000 }, 3000, 192)).toBe(true);
    expect(replacesLogo({ width: 180, height: 180, bytes: 2000 }, 3000, 192)).toBe(false);
    expect(replacesLogo({ width: 180, height: 180, bytes: 9000 }, 3000, 192)).toBe(true);
  });
  it('notices a lost shape in a black logo on a transparent background, which the plain score cannot see', () => {
    const mark = sampleMark(32, (x, y) => (x > 7 && x < 24 && y > 7 && y < 24 ? 255 : 0));
    const lost = sampleMark(32, () => 255);
    expect(structuralSimilarity(mark, lost)).toBe(1);
    expect(transparentSimilarity(mark, lost)).toBeLessThan(0.6);
    expect(transparentSimilarity(mark, mark)).toBeCloseTo(1, 10);
  });
  it('judges the mark, not the empty background around it', () => {
    const mark = sampleMark(192, (x, y) => (x > 80 && x < 112 && y > 80 && y < 112 && (x + y) % 6 < 3 ? 255 : 0));
    const blurred = sampleMark(192, (x, y) => (x > 80 && x < 112 && y > 80 && y < 112 ? 128 : 0));
    expect(transparentSimilarity(mark, blurred)).toBeLessThan(0.7);
    expect(transparentSimilarity(sampleMark(16, () => 0), sampleMark(16, () => 0))).toBe(1);
  });
});
