// Owns: the visitor's categories: the one function that turns places into the tree the place panel lists. Categories are Room.category (plural names,
// fixed order). The toilets have sub-categories (men, women), from the explicit list in
// quick-places.ts, and the labs the built-in groups of place-category-groups.ts, which a search finds by name (D-academy-4); empty ones are left out.
// Does not own: Room.category or its singular names, which places are listed (listing-visibility.ts) or how the tree looks (components/search/).
// Tests: tests/unit/place-categories.test.ts
import type { RoomCategory } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import { LAB_GROUPS } from './place-category-groups';
import { quickRooms, type QuickKind } from './quick-places';

export interface CategoryNode<T> { id: string; name: { en: string; ar: string }; places: T[]; children?: CategoryNode<T>[] }
type Listed = { id: string; category: RoomCategory };

const ORDER = [
  ['laboratory', 'catLabs', ['laboratory']], ['public', 'catPublic', ['public']], ['office', 'catOffices', ['office']], ['restroom', 'catToilets', ['restroom']],
  ['changing', 'catChanging', ['changing']], ['classroom', 'catClassrooms', ['classroom']], ['service', 'catServices', ['service']], ['other', 'catOther', ['other', 'circulation']],
] as const;
const TOILETS: readonly (readonly [QuickKind, 'toiletMen' | 'toiletWomen'])[] = [['toilet-men', 'toiletMen'], ['toilet-women', 'toiletWomen']];
const both = (key: Parameters<typeof t>[1]) => ({ en: t('en', key), ar: t('ar', key) });

/** Places keep the order they came in. */
export function categoryTree<T extends Listed>(places: readonly T[]): CategoryNode<T>[] {
  return ORDER.map(([id, key, from]) => {
    const own = places.filter(place => (from as readonly RoomCategory[]).includes(place.category));
    const groups = id === 'restroom' ? TOILETS.map(([kind, name]) => ({ id: kind as string, name: both(name), places: quickRooms(own, kind) }))
      : id === 'laboratory' ? LAB_GROUPS.map(group => ({ id: group.id, name: group.name, places: own.filter(place => group.places.includes(place.id)) })) : [];
    const children = groups.filter(child => child.places.length);
    return { id, name: both(key), places: own, ...(children.length ? { children } : {}) };
  }).filter(node => node.places.length > 0);
}

/** A piece shorter than this is a name being typed, not a group. */
const SHORTEST = 3;
/** The places of a lab group named by the query, in either language, from the start of the name (an Arabic name also without its article). */
export function placesInGroupNamed<T extends Listed>(places: readonly T[], query: string): T[] {
  const wanted = query.trim().toLocaleLowerCase();
  if (wanted.length < SHORTEST) return [];
  const named = (name: string) => name.toLocaleLowerCase().startsWith(wanted) || name.replace(/^ال/, '').startsWith(wanted);
  const refs = new Set(LAB_GROUPS.flatMap(group => named(group.name.en) || named(group.name.ar) ? group.places : []));
  return places.filter(place => place.category === 'laboratory' && refs.has(place.id));
}
