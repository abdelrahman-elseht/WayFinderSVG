// Ownership: the pure parts of the shop logo slot (lib/media-compress, D090): where the logo sits in its square, when it replaces the original, and the
// score that sees transparency, the edge cleaner and the 5000 byte caps. The encoders themselves need a browser.
import { describe, expect, it } from 'vitest';
import { cleanEdges } from '../../apps/web/lib/media-compress/clean-edges';
import { LOGO_AVIF_QUALITIES, LOGO_SLOT } from '../../apps/web/lib/media-compress/constants';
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
  });
  it('promises at most 5000 bytes on every path, and tries quality levels from 85 down in steps of 5', () => {
    expect(LOGO_SLOT.cap).toBe(5000);
    expect(LOGO_SLOT.rescueCap).toBe(5000);
    expect([...LOGO_AVIF_QUALITIES]).toEqual(Array.from({ length: 14 }, (_, index) => 85 - index * 5));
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
  it('never keeps an original that is over the cap when there is a re-encode under it', () => {
    expect(replacesLogo({ width: 100, height: 100, bytes: LOGO_SLOT.cap + 1 }, LOGO_SLOT.cap, LOGO_SLOT.side)).toBe(true);
    expect(replacesLogo({ width: 100, height: 100, bytes: LOGO_SLOT.cap }, LOGO_SLOT.cap, LOGO_SLOT.side)).toBe(false);
    expect(replacesLogo({ width: 100, height: 100, bytes: 900 }, LOGO_SLOT.cap, LOGO_SLOT.side)).toBe(false);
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

describe('edge noise cleaner', () => {
  /** A one-colour square with a soft rim whose colour wobbles the way an un-premultiplied canvas readback does. */
  function noisyMark(): Uint8ClampedArray {
    const data = new Uint8ClampedArray(16 * 16 * 4);
    for (let y = 0; y < 16; y += 1) for (let x = 0; x < 16; x += 1) {
      const depth = Math.min(x, y, 15 - x, 15 - y); const alpha = [0, 40, 120][depth] ?? 255;
      const wobble = alpha === 255 || !alpha ? 0 : (x + y) % 3 - 1;
      data.set(alpha ? [200 + wobble, 30 - wobble, 60 + wobble, alpha] : [0, 0, 0, 0], (y * 16 + x) * 4);
    }
    return data;
  }
  const alphas = (data: Uint8ClampedArray) => Array.from(data.filter((_, index) => index % 4 === 3));

  it('gives the rim and the empty pixels the colour of the mark, moving nothing visible by more than 2 levels', () => {
    const noisy = noisyMark(); const before = Array.from(noisy);
    const cleaned = cleanEdges(noisy, 16, 16);
    expect(Array.from(noisy)).toEqual(before);
    expect(alphas(cleaned)).toEqual(alphas(noisy));
    for (let index = 0; index < cleaned.length; index += 4) {
      expect([cleaned[index], cleaned[index + 1], cleaned[index + 2]]).toEqual([200, 30, 60]);
      for (let channel = 0; channel < 3; channel += 1) expect(Math.abs(cleaned[index + channel]! - noisy[index + channel]!) * noisy[index + 3]! / 255).toBeLessThanOrEqual(2);
    }
  });
  it('keeps a half-transparent shape of another colour, and spreads that colour', () => {
    const row = new Uint8ClampedArray([0, 0, 0, 255, 250, 0, 0, 128, 249, 1, 0, 128, 0, 0, 0, 0]);
    expect(Array.from(cleanEdges(row, 4, 1))).toEqual([0, 0, 0, 255, 250, 0, 0, 128, 250, 0, 0, 128, 250, 0, 0, 0]);
  });
  it('changes nothing without an opaque pixel', () => {
    const faint = new Uint8ClampedArray([1, 2, 3, 100, 4, 5, 6, 0]);
    const cleaned = cleanEdges(faint, 2, 1);
    expect(Array.from(cleaned)).toEqual(Array.from(faint));
    expect(cleaned).not.toBe(faint);
  });
});
