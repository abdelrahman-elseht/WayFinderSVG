// Ownership: the addresses inside QR codes (lib/route-link.ts) and what a page makes of them (lib/phone-entry.ts).
import { describe, expect, it } from 'vitest';
import { pointLinkPath, readPointId, readRouteLink, routeLinkPath, type RouteLink } from '../../apps/web/lib/route-link';
import { phoneLanguage, pointEntry, routeEntry } from '../../apps/web/lib/phone-entry';
import { EMPTY_PUBLIC_VENUE, type VenuePoint } from '../../apps/web/lib/venue';

const read = (path: string) => readRouteLink(Object.fromEntries(new URL(path, 'https://x.test').searchParams));
const link: RouteLink = { start: 'point:atm-one', destination: 'B03-01-F-31', via: 'B03-transition-lift-5', accessibleOnly: true, language: 'ar' };
describe('route address', () => {
  it('reads back every field it writes, in both languages, for rooms and points', () => {
    expect(read(routeLinkPath(link))).toEqual(link);
    const plain: RouteLink = { start: 'B03-GF-G-01', destination: 'point:abc', via: null, accessibleOnly: false, language: 'en' };
    expect(read(routeLinkPath(plain))).toEqual(plain); expect(routeLinkPath(plain)).toBe('/r?f=B03-GF-G-01&t=point:abc&l=en');
  });
  it('drops anything not shaped like an id', () => {
    for (const bad of ['', '../../etc', '<script>', 'a b', 'point:', 'x'.repeat(200), 'point:point:a', 'a/b', '%00']) expect(readRouteLink({ f: bad, t: bad, v: bad, l: bad, a: bad }), bad).toEqual({ start: null, destination: null, via: null, accessibleOnly: false, language: null });
    expect(readRouteLink({ f: ['a', 'b'], t: ['a'], v: 'point:abc' })).toMatchObject({ start: null, destination: null, via: null }); expect(readRouteLink({})).toMatchObject({ start: null });
  });
  it('keeps the printed shape of a fixed code', () => { expect(pointLinkPath('atm-one')).toBe('/q/atm-one'); expect(readPointId('atm-one')).toBe('atm-one'); for (const bad of ['', 'A', '..', 'a/b', 'point:x']) expect(readPointId(bad)).toBeNull(); });
});

const point = (id: string, patch: Partial<VenuePoint> = {}): VenuePoint => ({ id, floorId: '01', point: [1, 2], link: { edgeId: 'e', at: [1, 2] }, name: { en: id, ar: id }, qr: true, active: true, ...patch });
const venue = { ...EMPTY_PUBLIC_VENUE, points: [point('sticker'), point('screen-a', { qr: false, floorId: 'GF' })] };
const room = (id: string, floorId: string, patch = {}) => ({ id, floorId, buildingId: 'B03', public: true, ...patch }) as Parameters<typeof routeEntry>[1]['rooms'][number];
const rooms = [room('R-1', 'GF'), room('R-2', '01'), room('R-3', 'GF'), room('R-closed', 'GF', { availability: { status: 'unavailable', reason: { en: '', ar: '' } } }), room('R-soon', 'GF', { place: { status: 'coming-soon' } }), room('R-hidden', 'GF', { public: false }), room('R-other', 'GF', { buildingId: 'X' })];
const enter = (patch: Partial<ReturnType<typeof readRouteLink>>) => routeEntry({ start: 'R-1', destination: 'R-2', via: 'lift', accessibleOnly: false, language: null, ...patch }, { rooms, venue, buildingId: 'B03' }, 'ar');
describe('what a scanned address opens', () => {
  it('a sticker says where it hangs; an unknown, retired or non-sticker id only gives a notice', () => {
    expect(pointEntry('sticker', venue, 'ar')).toMatchObject({ startId: 'point:sticker', hereId: 'point:sticker', floorId: '01', language: 'ar', notice: null });
    for (const id of ['gone', 'screen-a', null]) expect(pointEntry(id, venue, 'en')).toMatchObject({ startId: null, hereId: null, floorId: null, notice: 'code-retired' });
  });
  it('a route keeps its ends, its lift and its language, and never claims "you are here"', () => {
    expect(enter({ language: 'en', accessibleOnly: true })).toMatchObject({ startId: 'R-1', destinationId: 'R-2', destinationFloorId: '01', transitionId: 'lift', accessibleOnly: true, language: 'en', floorId: 'GF', notice: null, hereId: null });
    expect(enter({ start: 'point:screen-a' })).toMatchObject({ startId: 'point:screen-a', language: 'ar' }); expect(enter({ destination: 'R-3' })).toMatchObject({ transitionId: null });
  });
  it('drops an end that is unknown, hidden, of another building or not open, and says so', () => {
    for (const destination of ['nope', null, 'R-hidden', 'R-other', 'R-closed', 'R-soon', 'R-1']) expect(enter({ destination }), String(destination)).toMatchObject({ startId: 'R-1', destinationId: null, transitionId: null, notice: 'route-changed' });
    expect(enter({ start: 'nope' })).toMatchObject({ startId: null, destinationId: 'R-2', transitionId: null, notice: 'route-changed' });
  });
  it('takes the first of Arabic and English a phone asks for', () => {
    expect(phoneLanguage('ar-EG,en;q=0.8')).toBe('ar'); expect(phoneLanguage('fr-FR,ar;q=0.9,en;q=0.8')).toBe('ar'); expect(phoneLanguage('en-GB,ar')).toBe('en'); for (const other of ['fr', '', null, undefined, 'arn']) expect(phoneLanguage(other)).toBe('en');
  });
});
