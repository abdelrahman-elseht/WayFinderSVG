// Owns: turning the CMS shops (`places` of the venue file) into what a visitor reads and hears (T401, D091). Pure functions over a floor's rooms and content:
// once applied, every reader (lists, search, roof names, card, speech, route steps) sees an ordinary room with the shop's data, so no reader looks shops up.
// A block with a shop shows only the shop: an empty field stays empty and never falls back to the previous occupant. A block without one is returned as it is.
// Does not own: which rooms are listed (listing-visibility.ts), which may be a destination (destination-block.ts), how names are written (display-name.ts)
// or the records and their rules (venue/places.ts). Geometry, doors and the route graph are never changed.
// Results are memoised on the input object and the floor's shops, because the map's caches key on the identity of `rooms` and `contents`.
import { coverImage, type FloorBundle, type Localized, type Room, type RoomContent } from '@wayfinding/map-engine';
import type { RoomTag, VenueFloorId, VenuePlace } from './venue';

type PlaceableRoom = Pick<Room, 'id' | 'code' | 'floorId' | 'name' | 'category' | 'aliases'> & Partial<Pick<Room, 'availability' | 'navigationNote' | 'place'>>;

/** One language is enough for a name (a brand often has only one): the other language shows the same. */
const inBoth = ({ en, ar }: Localized): Localized => ({ en: en.trim() || ar.trim(), ar: ar.trim() || en.trim() });
/** The ways a visitor types a block code. The drawing's other aliases are the previous occupant's names. */
const codeAliases = (code: string) => [...new Set([code, code.replace('-', ' '), code.replace('-', '')])];

/** Used when a drawing note cannot be told without the previous occupant's name. It keeps the qualification that matters: where the route ends and that access is unverified. */
const PLAIN_ROUTE_NOTE: Localized = {
  en: 'Route ends at the mapped entrance or approach; doorway access and accessibility are unverified.',
  ar: 'ينتهي المسار عند المدخل أو نقطة الاقتراب المرسومة؛ لم يتم التحقق من الدخول أو إمكانية الوصول.',
};
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The drawing's note about how the route ends, with the shop's name where it names the previous occupant. */
export function placeNote(note: Localized, room: Pick<Room, 'name' | 'aliases'>, name: Localized): Localized {
  const former = [room.name.en, room.name.ar, ...room.aliases].filter(text => /\p{L}{3}/u.test(text)).sort((a, b) => b.length - a.length);
  const rename = (text: string, to: string) => former.reduce((current, from) => current.replace(new RegExp(`(?:(?<![\\p{L}\\p{N}])|(?<=لـ))${escaped(from)}(?![\\p{L}\\p{N}])`, 'giu'), () => to), text);
  const next = { en: rename(note.en, name.en), ar: rename(note.ar, name.ar) };
  // Arabic joins "the" and prepositions to the word, so a name can survive the exact match.
  const names = (text: string, to: string) => { const rest = text.split(to).join(' ').toLowerCase(); return former.some(from => rest.includes(from.toLowerCase())); };
  return names(next.en, name.en) || names(next.ar, name.ar) ? PLAIN_ROUTE_NOTE : next;
}

/** The room as visitors see it once `place` stands on its block. */
export function placeRoom<T extends PlaceableRoom>(room: T, place: VenuePlace): T {
  const name = place.status === 'vacant' ? { en: room.code, ar: room.code } : inBoth(place.name);
  return {
    ...room, name, category: place.category, aliases: codeAliases(room.code),
    // The drawing's availability was about the previous occupant; the shop's own status replaces it.
    availability: undefined,
    ...(room.navigationNote ? { navigationNote: placeNote(room.navigationNote, room, name) } : {}),
    place: { status: place.status, logo: place.status === 'vacant' ? null : place.logo, drawing: { name: room.name, category: room.category } },
  };
}

const NOTHING: Localized = { en: '', ar: '' };
const mediaAlt = (kind: 'image' | 'video', name: Localized): Localized => kind === 'image' ? { en: `Photo of ${name.en}`, ar: `صورة ${name.ar}` } : { en: `Video of ${name.en}`, ar: `فيديو ${name.ar}` };
/** The block's content with the shop's text and photo. The staff's choices about the block itself (colour, colour group, ink and text size) stay. */
export function placeContent(content: RoomContent, place: VenuePlace): RoomContent {
  const vacant = place.status === 'vacant'; const name = inBoth(place.name); const { presentation } = content;
  const roofText = { ...(presentation?.roofText?.color ? { color: presentation.roofText.color } : {}), ...(presentation?.roofText?.size ? { size: presentation.roofText.size } : {}), ...(vacant ? { hidden: true } : {}) };
  const media = vacant ? undefined : place.media?.map(item => ({ ...item, alt: mediaAlt(item.kind, name) }));
  const photo = vacant ? null : media ? coverImage(media) : place.photo;
  return {
    id: content.id, placeholder: false, description: vacant ? NOTHING : place.description,
    image: photo, imageAlt: photo ? mediaAlt('image', name) : NOTHING,
    ...(media ? { media } : {}),
    // The shop's own video only: the room's one describes the room.
    ...(!vacant && place.signLanguageVideo ? { signLanguageVideo: place.signLanguageVideo } : {}),
    presentation: {
      ...(presentation?.blockColor ? { blockColor: presentation.blockColor } : {}), ...(presentation?.colorGroupId ? { colorGroupId: presentation.colorGroupId } : {}),
      ...(Object.keys(roofText).length ? { roofText } : {}),
    },
  };
}

type FloorPlaces = { key: string; byRoom: Map<string, VenuePlace> };
const byFloor = new WeakMap<readonly VenuePlace[], Map<string, FloorPlaces>>();
/** The shops of one floor, or null when it has none. `key` is the same text for the same shops, so a venue update about something else rebuilds nothing. */
function floorPlaces(places: readonly VenuePlace[], floorId: string): FloorPlaces | null {
  if (!places.length) return null;
  let floors = byFloor.get(places);
  if (!floors) {
    floors = new Map();
    for (const id of new Set(places.map(place => place.floorId))) {
      const own = places.filter(place => place.floorId === id);
      floors.set(id, { key: JSON.stringify(own), byRoom: new Map(own.map(place => [place.roomId, place])) });
    }
    byFloor.set(places, floors);
  }
  return floors.get(floorId as VenueFloorId) ?? null;
}

const results = new WeakMap<object, { key: string; value: unknown }>();
function remembered<T extends object>(source: T, key: string, build: () => T): T {
  const hit = results.get(source);
  if (hit?.key === key) return hit.value as T;
  const value = build();
  results.set(source, { key, value });
  return value;
}

/** A floor directory (names, codes, categories) with the floor's shops in it. The same object when the floor has none. */
export function applyPlacesToDirectory<T extends { floor: { id: string }; rooms: readonly PlaceableRoom[] }>(directory: T, places: readonly VenuePlace[]): T {
  const own = floorPlaces(places, directory.floor.id);
  if (!own) return directory;
  return remembered(directory, own.key, () => ({ ...directory, rooms: directory.rooms.map(room => { const place = own.byRoom.get(room.id); return place ? placeRoom(room, place) : room; }) }));
}

type RoomTags = Readonly<Record<string, RoomTag>>;
const NO_TAGS: RoomTags = {};
/** The logo on a block's roof (D130): its shop's, or the block's own while no shop stands there. None when staff switched it off, and none on a vacant block. */
export function roofLogoOf(place: Pick<VenuePlace, 'status' | 'logo'> | undefined, tag: RoomTag | undefined): string | null {
  if (tag?.roofLogo === false || place?.status === 'vacant') return null;
  return (place ? place.logo : tag?.logo) ?? null;
}

/** A floor's map data and content with the floor's shops and roof logos in it. The graph is the very same object, so prepared routes stay valid. */
export function applyPlaces(bundle: FloorBundle, places: readonly VenuePlace[], tags: RoomTags = NO_TAGS): FloorBundle {
  const own = floorPlaces(places, bundle.floorData.floor.id);
  const logos = new Map<string, string>();
  for (const room of bundle.floorData.rooms) { const logo = roofLogoOf(own?.byRoom.get(room.id), tags[room.id]); if (logo) logos.set(room.id, logo); }
  if (!own && !logos.size) return bundle;
  return remembered(bundle, `${own?.key ?? ''}|${JSON.stringify([...logos])}`, () => {
    const placeOf = new Map(bundle.floorData.rooms.flatMap(room => { const place = own?.byRoom.get(room.id); return place ? [[room.contentRef, place] as const] : []; }));
    const rooms = bundle.floorData.rooms.map(room => {
      const place = own?.byRoom.get(room.id); const roofLogo = logos.get(room.id);
      const shown = place ? placeRoom(room, place) : room;
      return roofLogo ? { ...shown, roofLogo } : shown;
    });
    return {
      ...bundle, floorData: { ...bundle.floorData, rooms },
      contents: placeOf.size ? bundle.contents.map(content => { const place = placeOf.get(content.id); return place ? placeContent(content, place) : content; }) : bundle.contents,
    };
  });
}
