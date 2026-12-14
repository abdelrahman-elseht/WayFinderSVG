// Ownership: the Low reach stepping curation resolver (apps/web/lib/low-reach-curation.ts, D037): defaults, override-then-category rule, counts,
// and the resulting stepped list per floor on the real floor data (0 circulation rooms with the defaults).
import { describe, expect, it } from 'vitest';
import { CURATION_FLOORS, categoryCounts, curationForFloor, defaultFloorCuration, defaultSteppingCuration, filterSteppable, isSteppable } from '../../apps/web/lib/low-reach-curation';
import { CURATION_ROOMS } from '../../apps/web/lib/low-reach-room-ids';

const rooms = [{ id: 'a', category: 'office' }, { id: 'b', category: 'circulation' }, { id: 'c', category: 'laboratory' }, { id: 'd', category: 'service' }];

describe('curation resolver', () => {
  it('follows the category switches by default', () => {
    expect(filterSteppable(rooms, defaultFloorCuration()).map(room => room.id)).toEqual(['a', 'c']);
  });
  it('an override beats the category either way, and follow removes it', () => {
    const curation = { ...defaultFloorCuration(), overrides: { a: 'exclude' as const, d: 'include' as const } };
    expect(filterSteppable(rooms, curation).map(room => room.id)).toEqual(['c', 'd']);
    expect(isSteppable(rooms[0], { ...curation, overrides: {} })).toBe(true);
  });
  it('turning a category off hides its rooms, but an include override still brings one back', () => {
    const curation = { categories: { ...defaultFloorCuration().categories, office: false }, overrides: { a: 'include' as const } };
    expect(isSteppable(rooms[0], curation)).toBe(true);
    expect(isSteppable({ id: 'z', category: 'office' }, curation)).toBe(false);
  });
  it('a floor without curation, or an unknown category, is stepped (nothing is hidden by accident)', () => {
    expect(isSteppable(rooms[1], undefined)).toBe(true);
    expect(isSteppable({ id: 'x', category: 'mystery' }, defaultFloorCuration())).toBe(true);
    expect(curationForFloor(undefined, 'GF')).toBeUndefined(); expect(curationForFloor(defaultSteppingCuration(), '09')).toBeUndefined();
  });
  it('counts rooms per category', () => {
    expect(categoryCounts(rooms)).toEqual({ laboratory: 1, restroom: 0, office: 1, circulation: 1, service: 1, other: 0 });
  });
  it('defaults on the real floors: GF 15, 01 23, 02 4 rooms, none of them circulation', () => {
    const expected = { GF: 15, '01': 23, '02': 4 };
    for (const floor of CURATION_FLOORS) {
      const stepped = filterSteppable(CURATION_ROOMS[floor], defaultSteppingCuration()[floor]);
      expect(stepped.length).toBe(expected[floor]);
      expect(stepped.filter(room => room.category === 'circulation')).toEqual([]);
      expect(stepped.every(room => ['laboratory', 'restroom', 'office'].includes(room.category))).toBe(true);
    }
  });
  it('the default curation objects are independent copies', () => {
    const first = defaultSteppingCuration(); first.GF.overrides.x = 'include'; first.GF.categories.other = true;
    expect(defaultSteppingCuration().GF).toEqual(defaultFloorCuration());
  });
});
