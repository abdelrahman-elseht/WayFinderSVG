// Ownership: what visitors read once the CMS puts a shop on a block (lib/apply-places.ts), who may be a destination (lib/destination-block.ts), and the readers
// that need no lookup because of it: names, lists, search, roof names, block height, speech. Shop names are samples; no logo files are used.
import { describe, expect, it } from 'vitest';
import type { FloorBundle, Room, RoomContent } from '@wayfinding/map-engine';
import { searchRooms } from '@wayfinding/search';
import gf from '../../data/buildings/B03/GF.json'; import gfGraph from '../../data/buildings/B03/GF.graph.json'; import gfContent from '../../content/B03/GF.json';
import first from '../../data/buildings/B03/01.json';
import { applyPlaces, applyPlacesToDirectory, placeNote, placeRoom } from '../../apps/web/lib/apply-places';
import { blockLabel, blockReason, destinationBlock } from '../../apps/web/lib/destination-block';
import { roomName } from '../../apps/web/lib/display-name';
import { isListedDestination } from '../../apps/web/lib/listing-visibility';
import { BLOCK_HEIGHT, FLAT_BLOCK_HEIGHT, roomBlockHeight } from '../../apps/web/components/blockFootprint';
import { roofBlocksFor, roomBlocksFor } from '../../apps/web/components/map-render/sceneModel';
import { buildCardSpeech } from '../../apps/web/components/room-popup/cardSpeech';
import { checkVenue, emptyVenue, type VenuePlace } from '../../apps/web/lib/venue';

const LAB = 'B03-GF-G-43'; const CLINIC = 'B03-GF-G-28'; const CORRIDOR_LOBBY = 'B03-GF-G-09';
const bundle = { floorData: gf, graph: gfGraph, contents: gfContent } as unknown as FloorBundle;
const shop = (patch: Partial<VenuePlace> = {}): VenuePlace => ({ roomId: LAB, floorId: 'GF', name: { en: 'Adidas Store', ar: 'أديداس' }, category: 'public', logo: null, description: { en: '', ar: '' }, photo: null, status: 'open', ...patch });
const room = (from: FloorBundle, id = LAB) => from.floorData.rooms.find(item => item.id === id)!;
const content = (from: FloorBundle, id = LAB) => from.contents.find(item => item.id === room(from, id).contentRef)!;
const roof = (from: FloorBundle, language: 'en' | 'ar', id = LAB) => { const { rooms } = from.floorData; return roofBlocksFor(roomBlocksFor(rooms, from.contents), rooms, from.contents, language).find(item => item.id === id)!; };
const found = (from: FloorBundle, query: string, language: 'en' | 'ar' = 'en') => searchRooms(from.floorData.rooms, query, language).map(item => item.id);

describe('a shop on a block', () => {
  it('changes nothing, not even object identity, on a floor without shops', () => {
    expect(applyPlaces(bundle, [])).toBe(bundle);
    expect(applyPlaces(bundle, [shop({ roomId: 'B03-01-F-11', floorId: '01' })])).toBe(bundle);
  });
  it('gives the same objects for the same shops and keeps the route graph, so no cache of the map or of routes is lost', () => {
    const once = applyPlaces(bundle, [shop()]);
    expect(applyPlaces(bundle, [structuredClone(shop())])).toBe(once);
    expect(once.graph).toBe(bundle.graph);
    expect(room(once, 'B03-GF-G-24')).toBe(room(bundle, 'B03-GF-G-24'));
    const other = applyPlaces(bundle, [shop({ name: { en: 'ZARA', ar: '' } })]);
    expect(other).not.toBe(once); expect(room(other).name.en).toBe('ZARA');
  });
  it('writes the name exactly as typed, everywhere', () => {
    const placed = applyPlaces(bundle, [shop({ name: { en: 'ZARA', ar: '' } })]);
    expect(roomName(room(placed), 'en')).toBe('ZARA');
    expect(roomName(room(placed), 'ar')).toBe('ZARA'); // one language is enough
    expect(roof(placed, 'en').name).toBe('ZARA');
    expect(buildCardSpeech(room(placed), content(placed), 'en').text).toMatch(/^ZARA\. G-43/);
  });
  it('lists a shop whose name matches a hide rule, and lists a hidden block once a shop is on it', () => {
    expect(isListedDestination(room(applyPlaces(bundle, [shop()])))).toBe(true);
    const storage = gf.rooms.find(item => /^storage$/i.test(item.name.en))!;
    expect(isListedDestination(storage)).toBe(false);
    expect(isListedDestination(room(applyPlaces(bundle, [shop({ roomId: storage.id })]), storage.id))).toBe(true);
  });
  it('is found by its own names in either language and by its code, and no longer by the previous occupant', () => {
    const before = room(bundle); const placed = applyPlaces(bundle, [shop({ name: { en: '', ar: 'محل الورد' } })]);
    expect(found(bundle, before.name.en)[0]).toBe(LAB);
    expect(found(placed, before.name.en)).not.toContain(LAB);
    expect(found(placed, before.name.ar, 'ar')).not.toContain(LAB);
    expect(found(placed, 'الورد', 'ar')[0]).toBe(LAB); expect(found(placed, 'الورد', 'en')[0]).toBe(LAB);
    for (const query of ['G-43', 'g43', 'G 43']) expect(found(placed, query)[0], query).toBe(LAB);
  });
  it('wins over an old sticker label and hidden roof text, and keeps the block colour staff chose', () => {
    const contents = structuredClone(bundle.contents) as RoomContent[];
    contents.find(item => item.id === room(bundle).contentRef)!.presentation = { blockColor: '#123456', stickerLabel: { en: 'Old label', ar: 'ملصق قديم' }, roofText: { hidden: true, content: 'code', size: 'larger' } };
    const labelled = { ...bundle, contents };
    expect(roof(labelled, 'en').name).toBe('Old label');
    const placed = roof(applyPlaces(labelled, [shop()]), 'en');
    expect(placed).toMatchObject({ name: 'Adidas Store', color: '#123456', size: 'larger' });
    expect(placed.hidden).toBeUndefined(); expect(placed.content).toBeUndefined();
  });
  it('shows nothing for an empty field, never the previous description, photo or video', () => {
    const contents = structuredClone(bundle.contents) as RoomContent[];
    Object.assign(contents.find(item => item.id === room(bundle).contentRef)!, { image: '/media/rooms/old.avif', signLanguageVideo: { url: '/media/old.mp4' } });
    const placed = applyPlaces({ ...bundle, contents }, [shop()]);
    expect(content(placed)).toMatchObject({ image: null, description: { en: '', ar: '' }, placeholder: false });
    expect(content(placed).signLanguageVideo).toBeUndefined();
    const speech = buildCardSpeech(room(placed), content(placed), 'en');
    expect(speech.description.text).toBe(''); expect(speech.text).not.toMatch(/verified description/);
    const full = applyPlaces(bundle, [shop({ photo: '/media/rooms/new.avif', description: { en: 'Sports wear.', ar: '' } })]);
    expect(content(full)).toMatchObject({ image: '/media/rooms/new.avif', imageAlt: { en: 'Photo of Adidas Store', ar: 'صورة أديداس' } });
    expect(buildCardSpeech(room(full), content(full), 'en').description.text).toBe('Sports wear.');
  });
  it('keeps the height of the block, whatever the new category is', () => {
    expect(roomBlockHeight(room(applyPlaces(bundle, [shop({ category: 'circulation' })])))).toBe(BLOCK_HEIGHT);
    const lobby = room(applyPlaces(bundle, [shop({ roomId: CORRIDOR_LOBBY, category: 'public' })]), CORRIDOR_LOBBY);
    expect(lobby.category).toBe('public'); expect(roomBlockHeight(lobby)).toBe(FLAT_BLOCK_HEIGHT);
  });
  it('gives the drawing back when the shop is cleared', () => {
    applyPlaces(bundle, [shop()]);
    expect(applyPlaces(bundle, [])).toBe(bundle); expect(roomName(room(bundle), 'en')).not.toBe('Adidas Store');
  });
  it('applies to a floor directory the same way', () => {
    const directory = { floor: gf.floor, rooms: gf.rooms as unknown as Room[] };
    const placed = applyPlacesToDirectory(directory, [shop()]);
    expect(placed.rooms.find(item => item.id === LAB)).toMatchObject({ name: { en: 'Adidas Store', ar: 'أديداس' }, place: { status: 'open' } });
    expect(applyPlacesToDirectory(directory, [structuredClone(shop())])).toBe(placed);
  });
});

describe('the drawing note of a block with a shop', () => {
  it('names the shop where it named the previous occupant', () => {
    const note = room(applyPlaces(bundle, [shop({ roomId: CLINIC })]), CLINIC).navigationNote!;
    expect(note.en).toBe('Route ends at Reception entrance; continue through Reception to Adidas Store.');
    expect(note.ar).toContain('أديداس'); expect(note.ar).not.toContain('عيادة');
  });
  it('never leaves a previous name in any note of the building', () => {
    for (const source of [...gf.rooms, ...first.rooms] as unknown as Room[]) {
      if (!source.navigationNote) continue;
      const note = placeRoom(source, shop({ roomId: source.id })).navigationNote!;
      expect(note.en.toLowerCase(), source.code).not.toContain(source.name.en.toLowerCase());
      expect(note.ar, source.code).not.toContain(source.name.ar);
      expect(note.en.length).toBeGreaterThan(20);
    }
  });
  it('takes a name with special characters as plain text', () => {
    expect(placeNote({ en: 'Route ends at Clinic.', ar: '' }, { name: { en: 'Clinic', ar: 'العيادة' }, aliases: [] }, { en: '$& (Co.)', ar: '' }).en).toBe('Route ends at $& (Co.).');
  });
});

describe('who may be a destination', () => {
  const status = (value: VenuePlace['status'], roomId = LAB) => applyPlaces(bundle, [shop({ roomId, status: value })]);
  it('blocks a shop that has not opened, and says so on the roof, in speech and in lists', () => {
    const placed = status('coming-soon');
    expect(destinationBlock(room(placed))).toBe('coming-soon'); expect(isListedDestination(room(placed))).toBe(true);
    expect(roof(placed, 'en')).toMatchObject({ name: 'Adidas Store', code: 'Coming soon', codeDir: 'ltr', content: 'both' });
    expect(roof(placed, 'ar')).toMatchObject({ code: 'قريبًا', codeDir: 'rtl' });
    expect(buildCardSpeech(room(placed), content(placed), 'en').text).toContain('Coming soon');
  });
  it('leaves an empty block on the map without a name and out of the lists', () => {
    const placed = status('vacant');
    expect(destinationBlock(room(placed))).toBe('vacant'); expect(isListedDestination(room(placed))).toBe(false);
    expect(roof(placed, 'en')).toMatchObject({ hidden: true, name: 'G-43' });
    expect(JSON.stringify([room(placed).name, content(placed)])).not.toContain('Adidas');
  });
  it('blocks a room the drawing data marks unavailable, until an open shop takes its place', () => {
    expect(destinationBlock(room(bundle, CLINIC))).toBe('unavailable');
    expect(blockLabel(room(bundle, CLINIC), 'ar')).toBe('غير متاح الآن'); expect(blockReason(room(bundle, CLINIC), 'en')).toMatch(/Temporarily unavailable/);
    expect(destinationBlock(room(status('open', CLINIC), CLINIC))).toBeNull();
    expect(bundle.floorData.rooms.filter(item => destinationBlock(item)).map(item => item.code)).toEqual(['G-28']);
    expect(destinationBlock(null)).toBeNull();
  });
});

describe("a shop's own sign-language video (D166)", () => {
  const URL_ = `/api/media/${'c'.repeat(64)}.mp4`; const video = { url: URL_, transcript: { en: 'Welcome', ar: '' } };
  const withRoomVideo = { ...bundle, contents: bundle.contents.map(item => ({ ...item, signLanguageVideo: { url: '/media/room.mp4' } })) } as FloorBundle;
  const check = (value: unknown) => checkVenue({ ...emptyVenue(), places: [{ ...shop(), signLanguageVideo: value } as VenuePlace] }, { mode: 'published' });

  it("is the video visitors get, and the room's own video is never shown for a shop", () => {
    expect(content(applyPlaces(withRoomVideo, [shop({ signLanguageVideo: video })])).signLanguageVideo).toEqual(video);
    expect(content(applyPlaces(withRoomVideo, [shop()])).signLanguageVideo).toBeUndefined();
    expect(content(applyPlaces(withRoomVideo, [shop({ signLanguageVideo: video, status: 'vacant' })])).signLanguageVideo).toBeUndefined();
  });
  it('is stored only as an uploaded file, and a shop without one loads exactly as before', () => {
    expect(check(video).problems).toEqual([]);
    expect(check(video).data.places[0].signLanguageVideo).toEqual(video);
    const old = checkVenue({ ...emptyVenue(), places: [shop()] }, { mode: 'published' });
    expect(old.problems).toEqual([]); expect(old.data.places[0]).not.toHaveProperty('signLanguageVideo');
    for (const bad of [{ url: 'https://example.com/a.mp4' }, { url: '/api/media/x.mp4' }, { url: URL_, captions: [] }, { url: URL_, poster: 'https://example.com/p.png' }])
      expect(check(bad).problems.length, JSON.stringify(bad)).toBeGreaterThan(0);
  });
});
