// Owns: the pure edits and facts of the Categories tab: the places that can be chosen, the list staff start from, moving, and what has changed.
// Does not own: the tab's markup (../tabs/CategoriesTab.tsx), the rules of the data (lib/venue/categories.ts) or the visitor's tree (lib/place-categories.ts).
// Tests: tests/integration/cms-categories-tab.test.tsx
import type { Language, Localized, Room, RoomCategory, RoomContent } from '@wayfinding/map-engine';
import { placeContent, placeRoom } from '../../../../lib/apply-places';
import { roomName } from '../../../../lib/display-name';
import { isListedDestination } from '../../../../lib/listing-visibility';
import { categoryTree } from '../../../../lib/place-categories';
import { isListedPoint, pointPlaceId } from '../../../../lib/places';
import { stableText, VENUE_FLOORS, type VenueCategory, type VenueCategoryGroup, type VenueData, type VenueFloorId } from '../../../../lib/venue';
import type { PlaceDrawing, VenueRooms } from '../venue-cms';

/** A place as the lists offer it, with what its small picture needs. */
export type Choice = {
  id: string; floorId: VenueFloorId; code: string; category: RoomCategory; name: Localized;
  thumb: Pick<Room, 'id' | 'place' | 'centroid' | 'polygon'>; content?: RoomContent;
};

/** Every place a visitor's list can hold, as the draft has it: listed blocks (with the draft's shops) and listed points. */
export function placeChoices(draft: Pick<VenueData, 'places' | 'points'>, rooms: VenueRooms, drawing?: PlaceDrawing): Choice[] {
  const shops = new Map(draft.places.map(place => [place.roomId, place]));
  const contents = new Map(drawing?.contents.map(item => [item.id, item as RoomContent]));
  return VENUE_FLOORS.flatMap(floorId => {
    const outlines = new Map(drawing?.rooms[floorId]?.map(room => [room.id, room]));
    const blocks = rooms[floorId].flatMap((info): Choice[] => {
      const shop = shops.get(info.id); const outline = outlines.get(info.id);
      const block = { ...info, floorId, aliases: [], centroid: outline?.centroid ?? [0, 0], polygon: outline?.polygon ?? null } as unknown as Room;
      const room = shop ? placeRoom(block, shop) : block;
      if (!isListedDestination(room)) return [];
      const own = outline && contents.get(outline.contentRef);
      return [{ id: room.id, floorId, code: room.code, category: room.category, name: { en: roomName(room, 'en'), ar: roomName(room, 'ar') }, thumb: room,
        content: shop ? placeContent(own ?? ({ id: room.id } as RoomContent), shop) : own }];
    });
    const points = draft.points.filter(point => point.floorId === floorId && point.active && isListedPoint(point)).map((point): Choice => ({
      id: pointPlaceId(point.id), floorId, code: '', category: 'service', name: point.name, thumb: { id: pointPlaceId(point.id), centroid: point.point, polygon: null },
    }));
    return [...blocks, ...points];
  });
}

/** What the lists show while nothing is saved (by room category, with the built-in lab groups), as a list staff can change. */
export const startList = (choices: readonly Choice[]): VenueCategory[] =>
  categoryTree(choices).map(node => ({ id: node.id, name: node.name, places: node.places.map(place => place.id),
    groups: (node.children ?? []).map(group => ({ id: group.id, name: group.name, places: group.places.map(place => place.id) })) }));
export const currentList = (saved: VenueCategory[] | undefined, choices: readonly Choice[]): VenueCategory[] => saved?.length ? saved : startList(choices);

/** Without places that no longer exist at all. A place only hidden for now (a vacant block) stays. */
export function pruned(list: VenueCategory[], known: ReadonlySet<string>): VenueCategory[] {
  const keep = <T extends VenueCategoryGroup>(node: T): T => ({ ...node, places: node.places.filter(ref => known.has(ref)) });
  return list.map(category => ({ ...keep(category), groups: category.groups.map(keep) }));
}

/** The item `id` put where `overId` is. */
export function moveTo<T extends { id: string }>(list: readonly T[], id: string, overId: string): T[] {
  const from = list.findIndex(item => item.id === id); const to = list.findIndex(item => item.id === overId);
  if (from < 0 || to < 0) return [...list];
  const next = [...list]; next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

export const unplacedCount = (list: readonly VenueCategory[], choices: readonly Choice[]): number => {
  const placed = new Set(list.flatMap(category => [category, ...category.groups]).flatMap(node => node.places));
  return choices.filter(choice => !placed.has(choice.id)).length;
};

/** One short phrase per change between two lists, in `language`. */
export function changes(before: readonly VenueCategory[], after: readonly VenueCategory[], language: Language): string[] {
  const say = (en: string, ar: string) => language === 'ar' ? ar : en;
  const name = (node: VenueCategoryGroup) => node.name[language].trim() || node.name.en.trim() || node.name.ar.trim() || say('(no name)', '(بلا اسم)');
  const places = (node: VenueCategoryGroup) => stableText([...node.places].sort());
  const out: string[] = [];
  const order = (a: readonly VenueCategoryGroup[], b: readonly VenueCategoryGroup[]) => {
    const kept = (list: readonly VenueCategoryGroup[], other: readonly VenueCategoryGroup[]) => list.map(node => node.id).filter(id => other.some(item => item.id === id));
    return stableText(kept(a, b)) !== stableText(kept(b, a));
  };
  if (order(before, after)) out.push(say('a new order', 'ترتيب جديد'));
  for (const category of after) {
    const old = before.find(item => item.id === category.id);
    if (!old) { out.push(say(`a new category, ${name(category)}`, `فئة جديدة: ${name(category)}`)); continue; }
    if (stableText(old.name) !== stableText(category.name)) out.push(say(`a new name, ${name(category)}`, `اسم جديد: ${name(category)}`));
    if (places(old) !== places(category)) out.push(say(`the places in ${name(category)}`, `أماكن ${name(category)}`));
    if (order(old.groups, category.groups)) out.push(say(`the order in ${name(category)}`, `الترتيب داخل ${name(category)}`));
    for (const group of category.groups) {
      const was = old.groups.find(item => item.id === group.id);
      if (!was) out.push(say(`a new group, ${name(group)}`, `مجموعة جديدة: ${name(group)}`));
      else {
        if (stableText(was.name) !== stableText(group.name)) out.push(say(`a new name, ${name(group)}`, `اسم جديد: ${name(group)}`));
        if (places(was) !== places(group)) out.push(say(`the places in ${name(group)}`, `أماكن ${name(group)}`));
      }
    }
    for (const group of old.groups) if (!category.groups.some(item => item.id === group.id)) out.push(say(`${name(group)} deleted`, `حُذفت ${name(group)}`));
  }
  for (const category of before) if (!after.some(item => item.id === category.id)) out.push(say(`${name(category)} deleted`, `حُذفت ${name(category)}`));
  return out;
}
