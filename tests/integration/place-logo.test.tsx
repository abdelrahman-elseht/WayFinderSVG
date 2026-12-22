// @vitest-environment jsdom
// Covers apps/web/components/PlaceLogo.tsx: only a logo that would vanish on white is marked for a contour (data-faint), and each file is read once.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Room } from '@wayfinding/map-engine';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlaceLogo } from '../../apps/web/components/PlaceLogo';
import { fitCircle } from '../../apps/web/components/logoTone';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const room = (name: string) => ({ place: { logo: `/api/media/${name}.webp` } }) as unknown as Room;
/** jsdom has no canvas and loads no pictures: a picture of one colour, already decoded. */
function pictures(colour: readonly [number, number, number]) {
  const data = new Uint8ClampedArray(64 * 64 * 4); for (let i = 0; i < data.length; i += 4) data.set([...colour, 255], i);
  const read = vi.fn(() => ({ data }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage() {}, getImageData: read } as unknown as never);
  vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(192); vi.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockReturnValue(192);
  return read;
}
const show = (name: string) => { render(<PlaceLogo room={room(name)} />); return screen.getByTestId('place-logo'); };
const load = (box: HTMLElement) => { const img = box.querySelector('img')!; Object.defineProperty(img, 'complete', { value: true, configurable: true }); fireEvent.load(img); };

describe('the contour of a logo in a list or on a card', () => {
  it('leaves a coloured logo alone', () => {
    const read = pictures([204, 0, 0]); const box = show('red'); load(box);
    expect(read).toHaveBeenCalledTimes(1); expect(box.hasAttribute('data-faint')).toBe(false); expect(box.hasAttribute('data-fit')).toBe(true); expect(box.style.getPropertyValue('--pl-s')).not.toBe('');
  });
  it('marks a white logo, and remembers it per file', () => {
    const read = pictures([255, 255, 255]); const box = show('white'); expect(box.hasAttribute('data-faint')).toBe(false); load(box);
    expect(box.hasAttribute('data-faint')).toBe(true); expect(box.hasAttribute('data-dark')).toBe(true); cleanup();
    expect(show('white').hasAttribute('data-faint')).toBe(true); expect(read).toHaveBeenCalledTimes(1);
  });
  it('reads a picture that was already there before React listened', () => {
    pictures([255, 255, 255]); vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
    expect(show('cached').hasAttribute('data-faint')).toBe(true);
  });
  it('draws no contour, and does not fail, where the canvas cannot be read', () => {
    pictures([255, 255, 255]); vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => { throw new Error('no canvas'); });
    const box = show('unreadable'); load(box); expect(box.hasAttribute('data-faint')).toBe(false); expect(box.hasAttribute('data-read')).toBe(true); expect(box.hasAttribute('data-fit')).toBe(false);
  });
});

describe('how a logo fills the round frame', () => {
  const paint = (inside: (x: number, y: number) => boolean) => { const data = new Uint8ClampedArray(64 * 64 * 4); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (inside(x, y)) data.set([200, 0, 0, 255], (y * 64 + x) * 4); return data; };
  /** Every solid pixel's corners, after the scale and shift, as a share of the radius. */
  const reach = (data: Uint8ClampedArray, fit: { scale: number; x: number; y: number }) => { let far = 0; for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (data[(y * 64 + x) * 4 + 3]) for (const [px, py] of [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]) far = Math.max(far, Math.hypot((px - 32) * fit.scale + fit.x * .64, (py - 32) * fit.scale + fit.y * .64) / 32); return far; };
  const width = (bw: number, fit: { scale: number }) => bw * fit.scale / 64;
  it('a wide mark with transparent bands grows to 84% of the width, centred', () => {
    const data = paint((x, y) => x >= 12 && x < 52 && y >= 28 && y < 36); const fit = fitCircle(data, 64)!;
    expect(width(40, fit)).toBeCloseTo(.84, 2); expect(fit.x).toBeCloseTo(0); expect(fit.y).toBeCloseTo(0); expect(reach(data, fit)).toBeLessThanOrEqual(.93);
  });
  it('a filled square keeps its corners inside', () => {
    const data = paint(() => true); const fit = fitCircle(data, 64)!;
    expect(reach(data, fit)).toBeCloseTo(.93, 2); expect(fit.scale).toBeLessThan(.7);
  });
  it('a shape off centre is centred, and nothing is cut', () => {
    const data = paint((x, y) => Math.hypot(x - 15, y - 20) < 8); const fit = fitCircle(data, 64)!;
    expect(fit.x).toBeGreaterThan(0); expect(fit.y).toBeGreaterThan(0); expect(reach(data, fit)).toBeLessThanOrEqual(.93 + .001); expect(width(15, fit)).toBeLessThanOrEqual(.841);
    expect(fitCircle(paint(() => false), 64)).toBeNull();
  });
});
