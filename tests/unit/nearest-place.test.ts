// The quick buttons (D093): the nearest place is routed exactly as "Go there" routes it, on the real B03 floors. Also: the demo data of
// scripts/demo passes the venue rules and every demo point is on the published paths.
import { beforeAll, describe, expect, it } from 'vitest';
import type { FloorBundle } from '@wayfinding/map-engine';
import { publishedFloorBundles } from '../../apps/web/lib/published-floors';
import { nearestPlace, nearestPlaces, walkTo, type NearestInput } from '../../apps/web/lib/nearest-place';
import { facilityPlaces } from '../../apps/web/lib/quick-places';
import { pointPlaces } from '../../apps/web/lib/places';
import { routeEnds } from '../../apps/web/lib/point-graph';
import { findRouteCached } from '../../apps/web/lib/route-prep';
import { checkVenue, emptyVenue } from '../../apps/web/lib/venue';
import { reachablePoints } from '../../apps/web/lib/venue-points';
import { DEMO_POINTS, withDemo } from '../../scripts/demo/demo-venue.mjs';

let bundles: FloorBundle[];
beforeAll(async () => { bundles = await publishedFloorBundles(); });
const rooms = () => bundles.flatMap(bundle => bundle.floorData.rooms);
const room = (code: string) => rooms().find(item => item.code === code)!;
const places = () => facilityPlaces(rooms(), emptyVenue().roomTags, pointPlaces(DEMO_POINTS as never, 'B03', id => id));
const from = (code: string, type: Parameters<ReturnType<typeof places>['get']>[0], accessibleOnly = false): NearestInput =>
  ({ candidates: places().get(type) ?? [], bundles, startFloorId: room(code).floorId, startNode: room(code).doorNodeId, accessibleOnly });
const floorOfAnswer = (input: NearestInput) => input.candidates.find(item => item.id === nearestPlace(input))?.floorId;

describe('quick buttons: nearest place', () => {
  it('has no ATM until one is placed', () => {
    expect(facilityPlaces(rooms(), emptyVenue().roomTags, []).has('atm')).toBe(false);
    expect(places().get('atm')?.map(item => item.floorId)).toEqual(['GF', '01']);
  });

  it('stays on the start floor when that floor has one, and picks the shortest walk', () => {
    for (const code of ['G-01', 'G-24', 'F-55']) for (const type of ['toilet-men', 'toilet-women', 'prayer'] as const) {
      const input = from(code, type);
      const answer = input.candidates.find(item => item.id === nearestPlace(input))!;
      expect(answer.floorId).toBe(room(code).floorId);
      const walks = input.candidates.filter(item => item.floorId === answer.floorId).map(item => walkTo(input, item)).filter(length => length !== null);
      expect(walkTo(input, answer)).toBe(Math.min(...walks));
    }
  });

  it('goes to another floor only when its own has none', () => {
    expect(floorOfAnswer(from('F-55', 'security'))).toBe('GF');
    expect(floorOfAnswer(from('S-11', 'prayer'))).toBeDefined();
  });

  it('also answers for the floor on the screen, else the floor nearest to it', () => {
    const on = (input: NearestInput, shownFloorId: string) => { const near = nearestPlaces({ ...input, shownFloorId })!; return [near.shown, near.visitor].map(item => input.candidates.find(place => place.id === item.id)!.floorId); };
    expect(on(from('G-01', 'toilet-men'), '01')).toEqual(['01', 'GF']);
    expect(on(from('G-01', 'atm'), '02')).toEqual(['01', 'GF']); // ATMs on GF and 01 only
    expect(on(from('G-01', 'toilet-men'), 'GF')).toEqual(['GF', 'GF']);
  });

  it('measures the very route that Go there draws', () => {
    const input = from('G-01', 'toilet-men');
    const target = input.candidates.find(item => item.id === nearestPlace(input))!;
    const floor = bundles.find(bundle => bundle.floorData.floor.id === 'GF')!.graph;
    const ends = routeEnds(floor, { startNode: input.startNode, destinationNode: target.doorNodeId });
    const route = findRouteCached(ends.graph, ends.startNode, ends.destinationNode, { accessibleOnly: false, unsafeGeometry: true });
    expect(route.status).toBe('ok');
    expect(walkTo(input, target)).toBe(route.distance);
  });

  it('answers nothing when step-free access is asked for and unverified', () => {
    expect(nearestPlace(from('G-01', 'toilet-men', true))).toBeNull();
  });

  it('leaves out a tagged room that cannot be a destination', () => {
    const closed = rooms().map(item => item.code === 'G-33' ? { ...item, availability: { status: 'unavailable' as const, reason: { en: 'x', ar: 'x' } } } : item);
    expect(facilityPlaces(closed, emptyVenue().roomTags, []).get('prayer')?.map(item => item.floorId)).toEqual(['01']);
  });
});

describe('demo data', () => {
  it('passes the published rules and every point is on the paths as stored', () => {
    const shop = { roomId: 'B03-GF-G-24', floorId: 'GF', name: { en: 'DEMO', ar: 'تجريبي' }, category: 'public', status: 'open', logo: null, photo: null, description: { en: '', ar: '' } };
    const data = withDemo(emptyVenue(), [shop], []);
    expect(checkVenue(data, { mode: 'published' }).problems).toEqual([]);
    expect(reachablePoints(data.points as never, bundles)).toBe(data.points);
    for (const point of data.points) expect(point.name.en.startsWith('DEMO ')).toBe(true);
  });
});
