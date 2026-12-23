// The quick buttons: the nearest place by the length of the route from the start, the shown floor first, on the real B03 floors.
import { describe, expect, it } from 'vitest';
import { createMapRegistry, type FloorBundle, type Room } from '@wayfinding/map-engine';
import { nearestPlaces } from '../../apps/web/lib/nearest-place';
import { QUICK_KINDS, quickRooms } from '../../apps/web/lib/quick-places';
import { findRouteCached } from '../../apps/web/lib/route-prep';
import floor from '../../data/buildings/B03/GF.json';
import graph from '../../data/buildings/B03/GF.graph.json';
import content from '../../content/B03/GF.json';
import firstFloor from '../../data/buildings/B03/01.json';
import firstGraph from '../../data/buildings/B03/01.graph.json';
import firstContent from '../../content/B03/01.json';
import secondFloor from '../../data/buildings/B03/02.json';
import secondGraph from '../../data/buildings/B03/02.graph.json';
import secondContent from '../../content/B03/02.json';

const registry = createMapRegistry([
  { floorData: floor, graph, contents: content, allowUnsafeGeometry: true },
  { floorData: firstFloor, graph: firstGraph, contents: firstContent, allowUnsafeGeometry: true },
  { floorData: secondFloor, graph: secondGraph, contents: secondContent },
] as never);
const bundles: FloorBundle[] = ['GF', '01', '02'].map(id => registry.getFloor('B03', id)!);
const rooms: Room[] = bundles.flatMap(bundle => bundle.floorData.rooms);
const entrance = bundles[0].floorData.rooms.find(room => room.id === 'B03-GF-G-05')!.doorNodeId!;
const near = (startFloorId: string, startNode: string | null, places: readonly Room[], accessibleOnly = false, shownFloorId = startFloorId) =>
  nearestPlaces({ bundles, startFloorId, shownFloorId, startNode, places, accessibleOnly })?.shown ?? null;

describe('nearestPlaces', () => {
  const both = (shownFloorId: string, places: readonly Room[]) => nearestPlaces({ bundles, startFloorId: 'GF', shownFloorId, startNode: entrance, places, accessibleOnly: false })!;
  it('offers the visitor the start floor first and the shown floor its own neighbour', () => {
    const tied = quickRooms(rooms, 'toilet-men').filter(room => room.floorId !== '02'); // GF (the start) and 01
    const answer = both('02', tied);
    expect([answer.visitor.floorId, answer.shown.floorId]).toEqual(['GF', '01']);
  });
  it('offers one room when both answers are the same', () => {
    const answer = both('02', quickRooms(rooms, 'prayer-women'));
    expect(answer.visitor.id).toBe(answer.shown.id);
  });
  it('takes the shortest route on the start floor, for each quick kind, from a ground floor door', () => {
    for (const kind of QUICK_KINDS) {
      const all = quickRooms(rooms, kind);
      if (!all.some(room => room.floorId === 'GF')) continue; // the women's prayer room is on First Floor only
      const chosen = near('GF', entrance, all)!;
      expect(chosen.floorId, kind).toBe('GF');
      const length = (room: Room) => { const route = findRouteCached(bundles[0].graph, entrance, room.doorNodeId, { accessibleOnly: false, unsafeGeometry: true }); return route.status === 'ok' ? route.distance : Infinity; };
      expect(length(chosen), kind).toBe(Math.min(...all.filter(room => room.floorId === 'GF').map(length)));
    }
  });
  it('goes to another floor only when the start floor has none', () => {
    const start = bundles[2].floorData.rooms.find(room => room.id === 'B03-02-S-07')!.doorNodeId!;
    expect(quickRooms(rooms, 'prayer-women').some(room => room.floorId === '02')).toBe(false);
    const chosen = near('02', start, quickRooms(rooms, 'prayer-women'));
    expect(chosen).not.toBeNull();
    expect(chosen!.floorId).not.toBe('02');
    expect(near('02', start, quickRooms(rooms, 'toilet-men'))!.floorId).toBe('02');
  });
  it('takes the floor on the screen before the start floor, for each kind it has', () => {
    for (const shown of ['GF', '01', '02']) for (const kind of QUICK_KINDS) {
      const all = quickRooms(rooms, kind); if (!all.some(room => room.floorId === shown)) continue;
      expect(near('GF', entrance, all, false, shown)!.floorId, `${kind} ${shown}`).toBe(shown);
    }
  });
  it('takes the floor nearest to the shown one when it has none: Second Floor gets the First, not the start floor', () => {
    const both = [...quickRooms(rooms, 'prayer-men'), ...quickRooms(rooms, 'prayer-women')]; // one on GF, one on 01
    expect(near('GF', entrance, both, false, '02')!.floorId).toBe('01');
  });
  it('decides a tie between two floors as near by the shortest route', () => {
    const tied = quickRooms(rooms, 'toilet-men').filter(room => room.floorId !== '01'); // GF and 02 are one floor from 01
    expect(near('GF', entrance, tied, false, '01')!.floorId).toBe('GF');
    const upstairs = bundles[2].floorData.rooms.find(room => room.id === 'B03-02-S-07')!.doorNodeId!;
    expect(near('02', upstairs, tied, false, '01')!.floorId).toBe('02');
  });
  it('offers nothing without a start point or without a reachable candidate', () => {
    expect(near('GF', null, quickRooms(rooms, 'prayer-men'))).toBeNull();
    expect(near('GF', entrance, [])).toBeNull();
    expect(near('GF', entrance, quickRooms(rooms, 'prayer-men').map(room => ({ ...room, doorNodeId: null })))).toBeNull();
  });
});
