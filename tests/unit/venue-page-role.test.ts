// Ownership: screen or visitor page by address (lib/page-role.ts) and what an update means (lib/venue-updates.ts).
import { describe, expect, it, vi } from 'vitest';
import { pageRole, screenPoint, startAddress } from '../../apps/web/lib/page-role';
import { askVenue, updateKind } from '../../apps/web/lib/venue-updates';
import { EMPTY_PUBLIC_VENUE, type VenuePoint, type VenueResponse } from '../../apps/web/lib/venue';

const role = (href: string) => { const { hostname, pathname, search } = new URL(href); return pageRole({ hostname, pathname, search }); };
describe('page role', () => {
  it('is a screen only by ?screen= or on localhost', () => {
    expect(role('https://maps.example.com/?screen=entrance')).toEqual({ kind: 'screen', screenId: 'entrance' });
    expect(role('https://maps.example.com/?floor=01&screen=entrance')).toEqual({ kind: 'screen', screenId: 'entrance' });
    for (const host of ['localhost:3000', '127.0.0.1:3000', '[::1]:3000']) expect(role(`http://${host}/`)).toEqual({ kind: 'screen', screenId: null });
    for (const href of ['https://maps.example.com/', 'https://maps.example.com/?floor=01', 'https://maps.example.com/?screen=', 'https://maps.example.com/?screen=A%20B', 'http://192.168.1.20:3000/']) expect(role(href), href).toEqual({ kind: 'visitor' });
  });
  it('a scanned code is always a visitor page, also on localhost or with ?screen=', () => {
    for (const href of ['http://localhost:3000/q/atm-one', 'http://localhost:3000/r?f=a&t=b', 'https://maps.example.com/q/x?screen=entrance', 'https://maps.example.com/r?screen=entrance']) expect(role(href), href).toEqual({ kind: 'visitor' });
  });
  it('drops the last floor from the address and keeps the screen', () => {
    expect(startAddress({ pathname: '/', search: '?screen=entrance&floor=02' })).toBe('/?screen=entrance'); expect(startAddress({ pathname: '/', search: '?floor=02' })).toBe('/');
  });
  it('finds the point of a screen', () => {
    const point = { id: 'p-1', screenId: 'entrance', floorId: '01' } as VenuePoint; const venue = { ...EMPTY_PUBLIC_VENUE, points: [point] };
    expect(screenPoint(venue, 'entrance')).toBe(point); expect(screenPoint(venue, 'other')).toBeNull(); expect(screenPoint(venue, null)).toBeNull();
  });
});

describe('venue updates', () => {
  const base: VenueResponse = { revision: 'r1', build: 'b1', floors: { GF: 'g', '01': 'f', '02': 's' }, kioskSettings: 'k', venue: EMPTY_PUBLIC_VENUE };
  it('says how much has to happen', () => {
    expect(updateKind(base, { ...base })).toBe('none'); expect(updateKind(base, { ...base, revision: 'r2' })).toBe('venue');
    expect(updateKind(base, { ...base, revision: 'r2', floors: { ...base.floors, '02': 'new' } })).toBe('refresh'); expect(updateKind(base, { ...base, kioskSettings: 'new' })).toBe('refresh');
    expect(updateKind(base, { ...base, build: 'b2', kioskSettings: 'new' })).toBe('reload');
  });
  it('treats a lost network, an error page and an odd body alike: no answer', async () => {
    const answer = (body: string, status = 200) => vi.fn(async () => new Response(body, { status })) as unknown as typeof fetch;
    expect(await askVenue('entrance', answer(JSON.stringify(base)))).toEqual(base);
    expect(await askVenue(null, vi.fn(async () => { throw new TypeError('offline'); }) as unknown as typeof fetch)).toBeNull();
    for (const get of [answer('<html>', 200), answer('{}', 200), answer(JSON.stringify(base), 503)]) expect(await askVenue(null, get)).toBeNull();
  });
});
