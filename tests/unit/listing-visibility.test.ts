import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { HIDE_RULES, hiddenByRule, isListedDestination, listedRooms, withSelectedRoom } from '../../apps/web/lib/listing-visibility';

const room = (en: string, id = en) => ({ id, name: { en, ar: '' } });

describe('isListedDestination (D061)', () => {
  it.each([
    ['Corridor 1', 'corridor'], ['CORRIDOR 4', 'corridor'], ['SERVICE CORRIDOR', 'corridor'],
    ['Stair', 'stairs'], ['Stairs 3', 'stairs'], ['Stair 02', 'stairs'], ['STAIR 03', 'stairs'],
    ['Lobby', 'lobby'], ['LOBBY', 'lobby'], ['Elevator Lobby', 'lobby'], ['ELEVATOR LOBBY', 'lobby'],
    ['Storage', 'storage'], ['STORAGE', 'storage'], ['Store', 'storage'],
    ['It Room', 'it-room'], ['IT ROOM', 'it-room'], ['IT Room', 'it-room'],
    ['Archives Room', 'archives'], ['ARCHIVES', 'archives'], ['PANTRY', 'pantry'], ['Valve Room', 'valve-room'], ['VALVE ROOM', 'valve-room'],
    ['Garbage Chute', 'garbage-chute'], ['GARBAGE CHUTE', 'garbage-chute'], ['Copy Room', 'copy-room'], ['COPY ROOM', 'copy-room'],
    ['Kitchen', 'kitchen'], ['KITCHEN', 'kitchen'], ['KITCHENETTE', 'kitchen'], ['Kitchenette', 'kitchen'],
    ['Elect Room', 'electrical-room'], ['ELECT ROOM', 'electrical-room'], ['Electrical Room', 'electrical-room'],
  ])('hides %s (%s)', (name, rule) => {
    expect(hiddenByRule(room(name))).toBe(rule);
    expect(isListedDestination(room(name))).toBe(false);
  });

  it.each([
    'Main Entrance', 'Hvac Cabinet', 'Control Room', 'Av Control Room', 'Services', 'SERVICES', 'Service', 'Service Room',
    'Female Toilets', 'MALE TOILET', 'Operations Office', 'Mechanical Lab', 'IOT Lab', 'AI Lab', 'Auditorium', 'Cafeteria', 'Prayer Room', 'FEMALE CHANGING ROOM',
    'Restore Room', 'Fitness Room', 'Bookstore', 'Stairwell Gallery',
  ])('keeps %s listed', name => expect(isListedDestination(room(name))).toBe(true));

  it('has a description and a unique id for every rule', () => {
    expect(new Set(HIDE_RULES.map(rule => rule.id)).size).toBe(HIDE_RULES.length);
    for (const rule of HIDE_RULES) expect(rule.description.length).toBeGreaterThan(5);
  });

  it('listedRooms filters and withSelectedRoom keeps the held room in place', () => {
    const rooms = [room('Lab', 'a'), room('Storage', 'b'), room('Lobby', 'c'), room('Office', 'd')];
    expect(listedRooms(rooms).map(item => item.id)).toEqual(['a', 'd']);
    expect(withSelectedRoom(rooms, null).map(item => item.id)).toEqual(['a', 'd']);
    expect(withSelectedRoom(rooms, 'b').map(item => item.id)).toEqual(['a', 'b', 'd']);
    expect(withSelectedRoom(rooms, 'zzz').map(item => item.id)).toEqual(['a', 'd']);
  });

  it('hides exactly the expected rooms on the real floors, and nothing else', () => {
    const hidden: string[] = []; const visible: Record<string, number> = {};
    for (const floor of ['GF', '01', '02']) {
      const data = JSON.parse(readFileSync(`data/buildings/B03/${floor}.json`, 'utf8')) as { rooms: { id: string; public: boolean; name: { en: string } }[] };
      const publicRooms = data.rooms.filter(item => item.public);
      visible[floor] = publicRooms.filter(isListedDestination).length;
      hidden.push(...publicRooms.filter(item => !isListedDestination(item)).map(item => item.id));
    }
    expect(visible).toEqual({ GF: 30, '01': 31, '02': 13 });
    expect(hidden).toHaveLength(54 + 54 + 25 - 30 - 31 - 13);
    expect(hidden).toContain('B03-GF-G-14'); expect(hidden).toContain('B03-02-S-19'); expect(hidden).toContain('B03-01-F-49');
    expect(hidden).toContain('B03-GF-G-20'); expect(hidden).toContain('B03-02-S-25'); // Kitchen and KITCHENETTE (amendment 2026-12-21)
    expect(hidden).not.toContain('B03-GF-G-19'); // Service stays listed
    expect(hidden).not.toContain('B03-GF-G-01'); expect(hidden).not.toContain('B03-GF-G-49'); expect(hidden).not.toContain('B03-GF-G-38');
  });
});
