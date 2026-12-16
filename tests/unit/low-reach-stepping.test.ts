// Ownership: Low reach room stepping order (apps/web/lib/room-stepping.ts, D036) and the "every room is reachable" rule on the real floor data.
import { describe, expect, it } from 'vitest';
import { searchRooms } from '../../packages/search/src';
import { stepPosition, stepRoomId } from '../../apps/web/lib/room-stepping';
import { publicRoomsFor } from '../../apps/web/lib/public-rooms';
import { CURATION_FLOORS, defaultSteppingCuration, filterSteppable } from '../../apps/web/lib/low-reach-curation';
import gf from '../../data/buildings/B03/GF.json';
import first from '../../data/buildings/B03/01.json';
import second from '../../data/buildings/B03/02.json';

describe('stepRoomId', () => {
  const ids = ['a', 'b', 'c'];
  it('moves one room at a time and wraps at both ends', () => {
    expect(stepRoomId(ids, 'a', 1)).toBe('b');
    expect(stepRoomId(ids, 'c', 1)).toBe('a');
    expect(stepRoomId(ids, 'a', -1)).toBe('c');
    expect(stepRoomId(ids, 'b', -1)).toBe('a');
  });
  it('starts at the first room going forward and the last going back when nothing (or a filtered-out room) is current', () => {
    expect(stepRoomId(ids, null, 1)).toBe('a');
    expect(stepRoomId(ids, null, -1)).toBe('c');
    expect(stepRoomId(ids, 'gone', 1)).toBe('a');
  });
  it('returns null for an empty list and stays on a single room', () => {
    expect(stepRoomId([], null, 1)).toBeNull();
    expect(stepRoomId(['only'], 'only', 1)).toBe('only');
  });
  it('reports a 1-based position and the total', () => {
    expect(stepPosition(ids, 'b')).toEqual({ position: 2, total: 3 });
    expect(stepPosition(ids, null)).toEqual({ position: 0, total: 3 });
  });
});

describe('stepping reaches every room of a floor', () => {
  const floors = { GF: gf, '01': first, '02': second } as const;
  for (const [name, data] of Object.entries(floors)) {
    it(`floor ${name}: forward and backward stepping visit every public room exactly once per lap`, () => {
      const rooms = publicRoomsFor(data.rooms as never, 'B03');
      const ids = searchRooms(rooms, '', 'en').map(room => room.id);
      expect(ids.length).toBeGreaterThan(0);
      expect(new Set(ids).size).toBe(ids.length);
      for (const direction of [1, -1] as const) {
        const seen: string[] = []; let current: string | null = null;
        for (let i = 0; i < ids.length; i++) { current = stepRoomId(ids, current, direction); seen.push(current!); }
        expect(new Set(seen).size).toBe(ids.length);
        expect(stepRoomId(ids, current, direction)).toBe(seen[0]);
      }
    });
  }
  it('with the default curation the walk covers exactly the curated rooms of each floor, in directory order, and no circulation room', () => {
    const data = { GF: gf, '01': first, '02': second } as const;
    for (const floor of CURATION_FLOORS) {
      const rooms = publicRoomsFor(data[floor].rooms as never, 'B03');
      const directory = searchRooms(rooms, '', 'en');
      const ids = filterSteppable(directory, defaultSteppingCuration()[floor]).map(room => room.id);
      expect(ids.length).toBeGreaterThan(0);
      expect(directory.filter(room => ids.includes(room.id)).map(room => room.id)).toEqual(ids);
      expect(directory.filter(room => ids.includes(room.id) && room.category === 'circulation')).toEqual([]);
      let current: string | null = null; const walked = new Set<string>();
      for (let i = 0; i < ids.length; i++) { current = stepRoomId(ids, current, 1); walked.add(current!); }
      expect(walked.size).toBe(ids.length);
    }
  });
  it('follows a search: only the matching rooms are walked, in result order', () => {
    const rooms = publicRoomsFor(gf.rooms as never, 'B03');
    const results = searchRooms(rooms, 'toilets', 'en').map(room => room.id);
    expect(results.length).toBeGreaterThan(0);
    expect(results.length).toBeLessThan(rooms.length);
    let current: string | null = null; const walked: string[] = [];
    for (let i = 0; i < results.length; i++) { current = stepRoomId(results, current, 1); walked.push(current!); }
    expect(walked).toEqual(results);
  });
});

describe('new room types keep their old Low reach switch (D057)', () => {
  it('steps changing rooms with restrooms and public places with other', async () => {
    const { isSteppable, defaultFloorCuration, categoryCounts } = await import('../../apps/web/lib/low-reach-curation');
    const curation = defaultFloorCuration();
    expect(isSteppable({ id: 'a', category: 'changing' }, curation)).toBe(curation.categories.restroom);
    expect(isSteppable({ id: 'b', category: 'public' }, curation)).toBe(curation.categories.other);
    const counts = categoryCounts([{ id: 'a', category: 'changing' }, { id: 'b', category: 'public' }]);
    expect(counts.restroom).toBe(1);
    expect(counts.other).toBe(1);
  });
});
