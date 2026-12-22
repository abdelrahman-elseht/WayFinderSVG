// Ownership: which offers show (lib/live-offers.ts), the venue's day by the server's clock, what leaves the server, the list edits of the CMS tab, and the demo offers. Names are samples.
import { describe, expect, it, vi } from 'vitest';
import type { Room } from '@wayfinding/map-engine';
import { liveOffers, offerBlock, offerPhase, offerText } from '../../apps/web/lib/live-offers';
import { placeRoom } from '../../apps/web/lib/apply-places';
import { CURATION_ROOMS } from '../../apps/web/lib/low-reach-room-ids';
import { askVenue } from '../../apps/web/lib/venue-updates';
import { checkVenue, emptyVenue, EMPTY_PUBLIC_VENUE, publicVenue, type PlaceStatus, type VenueOffer } from '../../apps/web/lib/venue';
import { dayIn } from '../../apps/web/lib/venue/days';
import { addDays, byPhase, moveOffer, withOffersAllowed } from '../../apps/web/components/admin/venue/offers/offers-model';
import tags from '../../apps/web/lib/venue/default-room-tags.json';
import { withDemo } from '../../scripts/demo/demo-venue.mjs';

const A = 'B03-GF-G-24', B = 'B03-GF-G-47';
const offer = (id: string, patch: Partial<VenueOffer> = {}): VenueOffer => ({ id, roomId: A, title: { en: id, ar: '' }, details: { en: '', ar: '' }, image: null, firstDay: '2026-12-10', lastDay: '2026-12-20', ...patch });
const room = (id: string, extra: Partial<Room> = {}) => ({ id, code: id.slice(7), floorId: 'GF', name: { en: 'Lab', ar: 'معمل' }, category: 'laboratory', aliases: [], ...extra }) as unknown as Room;
const shop = (status: PlaceStatus) => placeRoom(room(A), { roomId: A, floorId: 'GF', name: { en: 'Sample', ar: '' }, category: 'public', logo: null, description: { en: '', ar: '' }, photo: null, status });
const on = { [A]: { offers: true }, [B]: { offers: true } };
const ids = (list: { offer: VenueOffer }[]) => list.map(item => item.offer.id);

describe('live offers', () => {
  it('shows from the first day to the last day, both included', () => {
    expect(['2026-12-09', '2026-12-10', '2026-12-20', '2026-12-21'].map(day => offerPhase(offer('a'), day))).toEqual(['coming', 'live', 'live', 'ended']);
    expect(offerPhase(offer('a', { firstDay: '2026-12-10', lastDay: '2026-12-10' }), '2026-12-10')).toBe('live');
  });
  it('changes day at midnight in the venue, also across summer time', () => {
    const day = (iso: string) => dayIn('Africa/Cairo', new Date(iso));
    expect([day('2026-12-20T21:59:59Z'), day('2026-12-20T22:00:00Z')]).toEqual(['2026-12-20', '2026-12-21']);
    expect([day('2026-07-20T20:59:59Z'), day('2026-07-20T21:00:00Z')]).toEqual(['2026-07-20', '2026-07-21']);
    // New York turns its clocks back on 1 November 2026: that day has 25 hours.
    const york = (iso: string) => dayIn('America/New_York', new Date(iso));
    expect([york('2026-11-01T03:59:59Z'), york('2026-11-01T04:00:00Z'), york('2026-11-02T04:59:59Z'), york('2026-11-02T05:00:00Z')]).toEqual(['2026-10-31', '2026-11-01', '2026-11-01', '2026-11-02']);
  });
  it('keeps the order of the mall and gives each offer its room', () => {
    const list = liveOffers([offer('b', { roomId: B }), offer('old', { lastDay: '2026-12-11' }), offer('a')], '2026-12-15', on, [room(A), room(B)]);
    expect(ids(list)).toEqual(['b', 'a']); expect(list[0].room.id).toBe(B);
  });
  it('hides a shop that is switched off, not open yet, vacant or unavailable, and says which', () => {
    const show = (tagsNow: typeof on | object, at: Room | undefined) => { const list = liveOffers([offer('a')], '2026-12-15', tagsNow as typeof on, at ? [at] : []); const why = offerBlock(offer('a'), tagsNow as typeof on, at); expect(list.length === 0).toBe(why !== null); return why; };
    expect(show(on, room(A))).toBeNull(); expect(show(on, shop('open'))).toBeNull();
    expect(show({}, room(A))).toBe('not-allowed'); expect(show({ [A]: { offers: false } }, room(A))).toBe('not-allowed');
    expect(show(on, shop('coming-soon'))).toBe('coming-soon'); expect(show(on, shop('vacant'))).toBe('vacant');
    expect(show(on, room(A, { availability: { status: 'unavailable', reason: { en: 'x', ar: 'x' } } as Room['availability'] }))).toBe('unavailable'); expect(show(on, undefined)).toBe('no-block');
  });
  it('shows a text typed in one language in both', () => { expect(offerText({ en: ' Sale ', ar: ' ' }, 'ar')).toBe('Sale'); expect(offerText({ en: '', ar: 'خصم' }, 'en')).toBe('خصم'); });
  it('knows in the CMS which room the drawing marks unavailable', () => { expect(CURATION_ROOMS.GF.filter(item => item.availability).map(item => item.code)).toEqual(['G-28']); });
});

describe('server', () => {
  it('never sends the offers of a shop whose switch is off', () => {
    const data = { ...emptyVenue(), offers: [offer('off-one'), offer('on-one', { roomId: B })], roomTags: { [B]: { offers: true } } };
    expect(publicVenue(data).offers.map(item => item.id)).toEqual(['on-one']);
  });
  it('gives its clock in the Date header, not in the body', async () => {
    const base = { revision: 'r', build: 'b', floors: { GF: '', '01': '', '02': '' }, kioskSettings: '', venue: EMPTY_PUBLIC_VENUE };
    const times: number[] = []; const get = (date?: string) => vi.fn(async () => Response.json(base, date ? { headers: { Date: date } } : {})) as unknown as typeof fetch;
    expect(await askVenue(null, get('Mon, 21 Dec 2026 22:00:00 GMT'), time => times.push(time))).toEqual(base);
    await askVenue(null, get(), time => times.push(time)); await askVenue(null, get('nonsense'), time => times.push(time));
    expect(times).toEqual([Date.parse('2026-12-21T22:00:00Z')]);
  });
});

describe('CMS list', () => {
  it('moves an offer among those of its own group only', () => {
    const offers = [offer('one'), offer('later', { firstDay: '2027-01-01', lastDay: '2027-01-02' }), offer('two')]; const today = '2026-12-15';
    expect(moveOffer(offers, 'two', -1, today).map(item => item.id)).toEqual(['two', 'later', 'one']);
    expect(moveOffer(offers, 'one', -1, today)).toBe(offers); expect(moveOffer(offers, 'later', 1, today)).toBe(offers);
    expect(byPhase(offers, today).coming.map(item => item.id)).toEqual(['later']);
  });
  it('counts days over a month end, and the switch leaves the other tag alone', () => {
    expect(addDays('2026-12-28', 6)).toBe('2027-01-03');
    const start = { [A]: { facility: 'info' as const } }; const allowed = withOffersAllowed(start, A, true);
    expect(allowed).toEqual({ [A]: { facility: 'info', offers: true } }); expect(withOffersAllowed(allowed, A, false)).toEqual(start); expect(withOffersAllowed(start, A, false)).toBe(start);
    expect(withOffersAllowed({ [B]: { offers: true } }, B, false)).toEqual({});
  });
});

it('the demo offers keep the building\'s own tags and pass the published rules', () => {
  const { roomTags: _none, ...before } = emptyVenue();
  const data = withDemo(before, [], [], [offer('demo-one')], tags);
  expect(data.roomTags).toMatchObject({ ...tags, [A]: { offers: true } }); expect(checkVenue(data, { mode: 'published' }).problems).toEqual([]);
  expect(emptyVenue().roomTags).toEqual(tags);
});
