// The explicit toilet and prayer room lists (apps/web/lib/quick-places.ts) against the real floor data.
import { describe, expect, it } from 'vitest';
import { QUICK_KINDS, QUICK_ROOM_IDS, quickRooms } from '../../apps/web/lib/quick-places';
import floor from '../../data/buildings/B03/GF.json';
import firstFloor from '../../data/buildings/B03/01.json';
import secondFloor from '../../data/buildings/B03/02.json';

const rooms = [floor, firstFloor, secondFloor].flatMap(item => item.rooms as { id: string; category: string; name: { en: string } }[]);
const listed = new Set(Object.values(QUICK_ROOM_IDS).flat());

describe('quick places', () => {
  it('names only rooms that exist, each in one list', () => {
    const ids = new Set(rooms.map(room => room.id));
    for (const id of listed) expect(ids.has(id), id).toBe(true);
    expect(Object.values(QUICK_ROOM_IDS).flat().length).toBe(listed.size);
  });
  it('leaves no restroom or prayer room out', () => {
    const missed = rooms.filter(room => (room.category === 'restroom' || /pray/i.test(room.name.en)) && !listed.has(room.id));
    expect(missed.map(room => `${room.id} ${room.name.en}`)).toEqual([]);
  });
  it('splits the two prayer rooms as the user said: G-33 for men, F-39 for women (D-academy-3)', () => {
    expect([QUICK_ROOM_IDS['prayer-men'], QUICK_ROOM_IDS['prayer-women']]).toEqual([['B03-GF-G-33'], ['B03-01-F-39']]);
  });
  it('offers only the rooms it is given, so a hidden one is never offered', () => {
    for (const kind of QUICK_KINDS) expect(quickRooms([], kind)).toEqual([]);
    expect(quickRooms(rooms.filter(room => room.id !== 'B03-GF-G-13'), 'toilet-men').map(room => room.id)).not.toContain('B03-GF-G-13');
  });
});
