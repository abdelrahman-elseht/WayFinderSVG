// @vitest-environment jsdom
// Ownership: small parts of feature 3: the saved route, the QR encoder wrapper, when a code may be printed, which piece of a route a phone frames, and which ads it may show.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetRoute, savedRoute, SAVED_ROUTE_MS, saveRoute } from '../../apps/web/lib/saved-route';
import { QR_QUIET, qrShape, qrSvgFile } from '../../apps/web/lib/qr';
import { codesAtRisk, printableCode } from '../../apps/web/lib/print-code';
import { legPoints, sliceRoute } from '../../apps/web/components/phone/phone-leg';
import { phonePictures } from '../../apps/web/components/phone/PhoneAd';
import { emptyVenue, type VenueAd, type VenuePoint } from '../../apps/web/lib/venue';

describe('saved route', () => {
  beforeEach(() => localStorage.clear());
  const route = { destinationId: 'R-1', accessibleOnly: true };
  it('is kept for two hours and can be forgotten', () => {
    saveRoute(route, 1000); expect(savedRoute(1000 + SAVED_ROUTE_MS - 1)).toEqual(route); expect(savedRoute(1000 + SAVED_ROUTE_MS)).toBeNull(); expect(localStorage.length).toBe(0);
    saveRoute(route); forgetRoute(); expect(savedRoute()).toBeNull();
  });
  it('ignores damaged data, a clock that went back, and a browser without storage', () => {
    saveRoute(route, 5000); expect(savedRoute(4000)).toBeNull();
    for (const text of ['{', '5', '{"destinationId":7,"at":1}', '[]']) { localStorage.setItem('wayfinding.route.v1', text); expect(savedRoute(2), text).toBeNull(); }
    const blocked = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => { throw new Error('denied'); });
    expect(() => { saveRoute(route); forgetRoute(); }).not.toThrow(); expect(savedRoute()).toBeNull(); blocked.mockRestore();
  });
});

describe('QR shape', () => {
  it('has the three finder patterns inside a clear border', () => {
    const { size, path } = qrShape('https://demo.example.com/q/abcdefgh', 'Q'); const dark = new Set<string>();
    for (const [, x, y, width] of path.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) for (let i = 0; i < +width; i += 1) dark.add(`${+x + i},${y}`);
    const end = size - QR_QUIET - 7;
    for (const [x, y] of [[QR_QUIET, QR_QUIET], [end, QR_QUIET], [QR_QUIET, end]]) for (let i = 0; i < 7; i += 1) for (let j = 0; j < 7; j += 1) expect(dark.has(`${x + i},${y + j}`)).toBe(!(Math.max(Math.abs(i - 3), Math.abs(j - 3)) === 2));
    for (const cell of dark) for (const value of cell.split(',').map(Number)) { expect(value).toBeGreaterThanOrEqual(QR_QUIET); expect(value).toBeLessThan(size - QR_QUIET); }
  });
  it('refuses text that is not a plain address, and escapes the title of a file', () => { for (const bad of ['', 'a b', 'أنت']) expect(() => qrShape(bad, 'M')).toThrow(); expect(qrSvgFile('https://x.test/q/abc', 'A & <B>')).toContain('<title>A &amp; &lt;B&gt;</title>'); });
});

describe('printing a code', () => {
  const point: VenuePoint = { id: 'abc', floorId: 'GF', point: [1, 1], link: { edgeId: 'e', at: [1, 1] }, name: { en: 'Hall', ar: 'صالة' }, qr: true, active: true };
  const data = (points: VenuePoint[], publicBaseUrl: string | null = 'https://maps.example.com') => { const venue = emptyVenue(); return { ...venue, points, settings: { ...venue.settings, publicBaseUrl } }; };
  it('needs a public address and a published sticker point', () => {
    expect(printableCode('abc', data([point]))).toMatchObject({ url: 'https://maps.example.com/q/abc' }); expect(printableCode('abc', data([point], null))).toEqual({ block: 'no-address' });
    for (const patch of [{ qr: false }, { active: false }, { link: null }]) expect(printableCode('abc', data([{ ...point, ...patch }]))).toEqual({ block: 'not-published' });
    expect(printableCode('new', data([point]))).toEqual({ block: 'not-published' });
  });
  it('waits for an unpublished change of what the sticker says', () => {
    expect(printableCode('abc', data([point]), data([{ ...point }]))).toHaveProperty('url');
    for (const patch of [{ name: { en: 'Other', ar: 'صالة' } }, { floorId: '01' as const }, { point: [5, 5] as [number, number] }, { active: false }]) expect(printableCode('abc', data([point]), data([{ ...point, ...patch }]))).toEqual({ block: 'unpublished-edit' });
  });
  it('counts the stickers a new address would stop', () => {
    const now = data([point, { ...point, id: 'two', qr: false }]); expect(codesAtRisk(now, 'https://maps.example.com')).toBe(0); expect(codesAtRisk(now, 'https://new.example.com')).toBe(1); expect(codesAtRisk(now, null)).toBe(1); expect(codesAtRisk(data([point], null), 'https://new.example.com')).toBe(0);
  });
});

describe('framing a step', () => {
  const line: [number, number][] = [[0, 0], [10, 0], [10, 10]];
  it('cuts a line by shares of its length', () => { expect(sliceRoute(line, .25, .75)).toEqual([[5, 0], [10, 0], [10, 5]]); expect(sliceRoute(line, 0, 1)).toEqual(line); expect(sliceRoute([[3, 3]], 0, 1)).toEqual([[3, 3]]); expect(sliceRoute([], 0, 1)).toEqual([]); });
  it('reaches from the step before to the step after, and to the end of the floor where there is none', () => {
    const steps = [{ part: 0, frac: 0 }, { part: 0, frac: .5 }, { part: 0, frac: 1 }, { part: 2, frac: .5 }];
    expect(legPoints(line, steps, 0, 0)).toEqual([[0, 0], [10, 0]]); expect(legPoints(line, steps, 1, 0)).toEqual(line); expect(legPoints(line, steps, 2, 0)).toEqual([[10, 0], [10, 10]]); expect(legPoints(line, steps, 3, 2)).toEqual(line);
  });
});

it('a phone ad is always a still picture', () => {
  const ad = (patch: Partial<VenueAd>): VenueAd => ({ id: 'a', name: 'n', kind: 'image', url: '/i', poster: null, durationSeconds: 5, active: true, ...patch });
  expect(phonePictures([ad({}), ad({ kind: 'video', url: '/v' }), ad({ kind: 'video', url: '/v', poster: '/p' })]).map(item => item.src)).toEqual(['/i', '/p']);
});
