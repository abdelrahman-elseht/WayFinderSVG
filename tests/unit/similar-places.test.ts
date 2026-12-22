// What a closure may offer in place of a cut-off place (S12, D067): only a real match, asked on the published rooms with the building's own tags.
import { beforeAll, describe, expect, it } from 'vitest';
import type { Room } from '@wayfinding/map-engine';
import { listedRooms } from '../../apps/web/lib/listing-visibility';
import { publishedFloorBundles } from '../../apps/web/lib/published-floors';
import { pointPlaces, type PointPlace } from '../../apps/web/lib/places';
import { facilityPlaces } from '../../apps/web/lib/quick-places';
import { similarCandidates } from '../../apps/web/lib/similar-places';
import { emptyVenue, type FacilityType, type VenuePoint } from '../../apps/web/lib/venue';

let drawn: Room[];
beforeAll(async () => { drawn = (await publishedFloorBundles()).flatMap(bundle => bundle.floorData.rooms); });
const tags = emptyVenue().roomTags ?? {};
const shop = (code: string, category: Room['category'], status = 'open') => ({ code, category, place: { status } });
const point = (id: string, facility?: FacilityType) => ({ id, floorId: 'GF', name: { en: id, ar: id }, point: [0, 0], active: true, link: {}, ...(facility ? { facility } : {}) }) as unknown as VenuePoint;

/** Codes (or point ids) offered for a place, with the given shops in the building. */
function offeredFor(code: string, shops: ReturnType<typeof shop>[] = [], points: VenuePoint[] = []) {
  const rooms = drawn.map(room => { const found = shops.find(item => item.code === room.code); return found ? { ...room, ...found } as unknown as Room : room; });
  const marks: PointPlace[] = pointPlaces(points, 'B03', () => 'Ground Floor');
  const all = [...rooms, ...marks]; const place = all.find(item => item.code === code || item.id === code)!;
  const type = 'venuePoint' in place ? (place as PointPlace).venuePoint.facility : tags[place.id]?.facility;
  return similarCandidates(place, type, facilityPlaces(rooms, tags, marks), [...listedRooms(rooms), ...marks]).map(({ id }) => { const item = all.find(entry => entry.id === id)!; return 'venuePoint' in item ? item.id : item.code; }).sort();
}

describe('similar places', () => {
  it('"other" is not a kind: a shop, the skylight or an office in it is offered nothing and never offered', () => {
    const shops = [shop('F-55', 'other'), shop('G-46', 'other')];
    for (const code of ['F-55', 'G-26', 'S-18', 'F-14']) expect(offeredFor(code, shops), code).toEqual([]);
  });
  it('no place in the building is ever answered with a staff room, a private office or the skylight', () => {
    const shops = [shop('G-47', 'service'), shop('F-52', 'service'), shop('F-51', 'office')];
    const own = new Set(shops.map(item => item.code));
    for (const place of drawn) for (const code of offeredFor(place.code, shops)) {
      if (own.has(code) || tags[drawn.find(item => item.code === code)!.id]?.facility) continue;
      expect(['public', 'laboratory', 'classroom'], `${place.code} -> ${code}`).toContain(drawn.find(item => item.code === code)!.category);
    }
    // Otherwise a closed coffee shop would lead to the HVAC cabinet.
    expect(offeredFor('G-47', shops)).toEqual(['F-52']); expect(offeredFor('G-49', shops)).toEqual([]);
  });
  it('a real kind still finds its like, without the place itself, empty blocks or shops that are not open', () => {
    const labs = offeredFor('S-11', [shop('F-55', 'laboratory', 'coming-soon'), shop('F-51', 'laboratory', 'vacant')]);
    expect(labs).toContain('G-43'); for (const code of ['S-11', 'F-55', 'F-51']) expect(labs).not.toContain(code);
  });
  it("toilets go by their type: men's for men's; changing rooms, which have none, get no answer", () => {
    expect(offeredFor('G-13')).toEqual(['F-24', 'F-44', 'G-42', 'S-07']); expect(offeredFor('F-12')).toEqual([]);
  });
  it('a point is similar by its type alone', () => {
    const points = [point('atm-1', 'atm'), point('atm-2', 'atm'), point('kiosk')];
    expect(offeredFor('point:atm-1', [shop('G-47', 'service')], points)).toEqual(['point:atm-2']); expect(offeredFor('point:kiosk', [shop('G-47', 'service')], points)).toEqual([]);
    expect(offeredFor('G-47', [shop('G-47', 'service')], points)).toEqual([]);
  });
});
