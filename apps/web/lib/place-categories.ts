// Owns: the visitor's categories: the one function that turns places into the tree the place panel lists. Categories are Room.category (plural names,
// fixed order). Only the toilets have sub-categories (men, women), from the explicit list in quick-places.ts; empty ones are left out.
// Does not own: Room.category or its singular names, which places are listed (listing-visibility.ts) or how the tree looks (components/search/).
// Tests: tests/unit/place-categories.test.ts
import type { RoomCategory } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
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
    const children = id === 'restroom' ? TOILETS.map(([kind, name]) => ({ id: kind, name: both(name), places: quickRooms(own, kind) })).filter(child => child.places.length) : [];
    return { id, name: both(key), places: own, ...(children.length ? { children } : {}) };
  }).filter(node => node.places.length > 0);
}
