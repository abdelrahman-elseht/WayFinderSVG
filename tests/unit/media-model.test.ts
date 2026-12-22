// The list of pictures and videos of a room or a shop: the one rule for reading it (packages/map-engine/src/media.ts), its validation in the floor data
// and the venue file, keeping the old single picture for older readers, and what a shop does to the previous occupant's media.
import { describe, expect, it } from 'vitest';
import type { FloorBundle, MediaItem, RoomContent } from '@wayfinding/map-engine';
import { MAX_MEDIA_ITEMS, coverImage, mediaList, validateFloorBundle, withCover } from '@wayfinding/map-engine';
import gf from '../../data/buildings/B03/GF.json'; import gfGraph from '../../data/buildings/B03/GF.graph.json'; import gfContent from '../../content/B03/GF.json';
import { applyPlaces } from '../../apps/web/lib/apply-places';
import { Checker } from '../../apps/web/lib/venue/check';
import { checkPlaces } from '../../apps/web/lib/venue/places';
import type { VenuePlace } from '../../apps/web/lib/venue';

const file = (letter: string, extension = 'avif') => `/api/media/${letter.repeat(64)}.${extension}`;
const PICTURE: MediaItem = { kind: 'image', url: file('a'), alt: { en: 'Front', ar: 'الواجهة' } };
const VIDEO: MediaItem = { kind: 'video', url: file('b', 'mp4'), poster: file('c') };
const validate = (patch: Partial<RoomContent>) => {
  const contents = structuredClone(gfContent) as RoomContent[]; Object.assign(contents[0], patch);
  return () => validateFloorBundle(structuredClone(gf), structuredClone(gfGraph), contents, { allowUnsafeGeometry: true });
};

describe('the rule', () => {
  it('is the list, or else the single picture, or nothing', () => {
    expect(mediaList(undefined, null)).toEqual([]);
    expect(mediaList(undefined, '/media/a.avif', { en: 'A', ar: 'أ' })).toEqual([{ kind: 'image', url: '/media/a.avif', alt: { en: 'A', ar: 'أ' } }]);
    expect(mediaList([VIDEO, PICTURE], '/media/old.avif')).toEqual([VIDEO, PICTURE]);
    expect(mediaList([], '/media/old.avif')).toEqual([]);
  });
  it('keeps the single picture as the first picture of the list, for older readers', () => {
    expect(coverImage([VIDEO, PICTURE])).toBe(PICTURE.url);
    expect(coverImage([VIDEO])).toBeNull();
    const before = { image: '/media/old.avif', imageAlt: { en: 'Old', ar: 'قديم' } };
    expect(withCover(before)).toBe(before);
    expect(withCover({ ...before, media: [VIDEO, PICTURE] })).toMatchObject({ image: PICTURE.url, imageAlt: PICTURE.alt });
    expect(withCover({ ...before, media: [] })).toMatchObject({ image: null, imageAlt: before.imageAlt });
  });
});

describe('floor data', () => {
  it('accepts a list, and data without one as before', () => {
    expect(validate({})).not.toThrow();
    expect(validate({ media: [PICTURE, VIDEO] })).not.toThrow();
  });
  it.each([
    ['too many', Array.from({ length: MAX_MEDIA_ITEMS + 1 }, () => PICTURE)],
    ['an unknown kind', [{ kind: 'audio', url: file('a') }]],
    ['an unsafe address', [{ kind: 'image', url: '//evil.example/a.png' }]],
    ['an unsafe poster', [{ kind: 'video', url: file('b', 'mp4'), poster: 'javascript:1' }]],
    ['half an alt text', [{ ...PICTURE, alt: { en: 'x', ar: '' } }]],
    ['not a list', PICTURE],
  ])('refuses %s', (_, media) => { expect(validate({ media: media as MediaItem[] })).toThrow(/media/); });
});

describe('shops in the venue file', () => {
  const shop = (patch: object = {}) => ({ roomId: 'B03-GF-G-43', floorId: 'GF', name: { en: 'Shop', ar: '' }, category: 'public', logo: null, description: { en: '', ar: '' }, photo: null, status: 'open', ...patch });
  const check = (value: object) => { const checker = new Checker('places', { mode: 'published' }); return { out: checkPlaces([value], checker)[0], problems: checker.problems }; };
  it('leaves a shop without a list as it was', () => {
    const { out, problems } = check(shop({ photo: file('a') }));
    expect(problems).toEqual([]); expect(out).not.toHaveProperty('media'); expect(out.photo).toBe(file('a'));
  });
  it('keeps the list and makes its first picture the photo', () => {
    const { out, problems } = check(shop({ photo: file('d'), media: [{ kind: 'video', url: file('b', 'mp4'), poster: file('c') }, { kind: 'image', url: file('a') }] }));
    expect(problems).toEqual([]); expect(out.photo).toBe(file('a'));
    expect(out.media).toEqual([{ kind: 'video', url: file('b', 'mp4'), poster: file('c') }, { kind: 'image', url: file('a') }]);
  });
  it.each([
    ['another site', [{ kind: 'image', url: 'https://example.com/a.png' }]],
    ['a video as a picture', [{ kind: 'image', url: file('b', 'mp4') }]],
    ['too many', Array.from({ length: MAX_MEDIA_ITEMS + 1 }, () => ({ kind: 'image', url: file('a') }))],
    ['an unknown field', [{ kind: 'image', url: file('a'), caption: 'x' }]],
  ])('refuses %s', (_, media) => { expect(check(shop({ media })).problems.length).toBeGreaterThan(0); });
});

describe('a shop on a block', () => {
  const bundle = () => {
    const contents = structuredClone(gfContent) as RoomContent[];
    const room = gf.rooms.find(item => item.id === 'B03-GF-G-43')!;
    Object.assign(contents.find(item => item.id === room.contentRef)!, { image: '/media/old.avif', media: [{ kind: 'image', url: '/media/old.avif' }, VIDEO] });
    return { floorData: gf, graph: gfGraph, contents } as unknown as FloorBundle;
  };
  const place = (patch: Partial<VenuePlace> = {}): VenuePlace => ({ roomId: 'B03-GF-G-43', floorId: 'GF', name: { en: 'Shop', ar: 'محل' }, category: 'public', logo: null, description: { en: '', ar: '' }, photo: null, status: 'open', ...patch });
  const content = (placed: FloorBundle) => placed.contents.find(item => item.id === placed.floorData.rooms.find(room => room.id === 'B03-GF-G-43')!.contentRef)!;
  it('replaces the previous occupant\'s pictures and videos completely', () => {
    expect(content(applyPlaces(bundle(), [place()])).media).toBeUndefined();
    expect(content(applyPlaces(bundle(), [place()])).image).toBeNull();
    const own = content(applyPlaces(bundle(), [place({ photo: PICTURE.url, media: [{ kind: 'image', url: PICTURE.url }, VIDEO] })]));
    expect(own.media!.map(item => item.url)).toEqual([PICTURE.url, VIDEO.url]);
    expect(own.media!.map(item => item.alt!.en)).toEqual(['Photo of Shop', 'Video of Shop']);
    expect(own.image).toBe(PICTURE.url);
  });
  it('has none when vacant', () => {
    const vacant = content(applyPlaces(bundle(), [place({ status: 'vacant', media: [PICTURE] })]));
    expect(vacant.media).toBeUndefined(); expect(vacant.image).toBeNull();
  });
});
