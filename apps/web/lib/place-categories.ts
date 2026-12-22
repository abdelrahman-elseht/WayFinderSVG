// Owns: the visitor's categories: the one function that turns places into the tree the place panel lists (order, plural names, empty ones left out),
// and finding places by a category's name. Today the source is Room.category; a staff-edited two-level list replaces the source here (`children`).
// Does not own: Room.category or its singular names, which places are listed (listing-visibility.ts) or how the tree looks (components/search/).
import type { RoomCategory } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';

export interface CategoryNode<T> { id: string; name: { en: string; ar: string }; places: T[]; children?: CategoryNode<T>[] }

const ORDER = [
  ['laboratory', 'catLabs', 'categoryLaboratory', ['laboratory']], ['public', 'catPublic', 'categoryPublic', ['public']],
  ['office', 'catOffices', 'categoryOffice', ['office']], ['restroom', 'catToilets', 'categoryRestroom', ['restroom']],
  ['changing', 'catChanging', 'categoryChanging', ['changing']], ['classroom', 'catClassrooms', 'categoryClassroom', ['classroom']],
  ['service', 'catServices', 'categoryService', ['service']], ['other', 'catOther', 'categoryOther', ['other', 'circulation']],
] as const;

export function categoryTree<T extends { category: RoomCategory }>(places: readonly T[]): CategoryNode<T>[] {
  return ORDER.map(([id, key, , from]) => ({ id, name: { en: t('en', key), ar: t('ar', key) }, places: places.filter(place => (from as readonly RoomCategory[]).includes(place.category)) }))
    .filter(node => node.places.length > 0);
}

/** A piece shorter than this is a name being typed, not a category. */
const SHORTEST = 3;
/** The places whose category is named by the query, in either language, plural or singular. */
export function placesInCategoryNamed<T extends { category: RoomCategory }>(places: readonly T[], query: string): T[] {
  const wanted = query.trim().toLocaleLowerCase();
  if (wanted.length < SHORTEST) return [];
  const hit = new Set<RoomCategory>();
  for (const [, key, singular, from] of ORDER) {
    const names = [t('en', key), t('ar', key), t('en', singular), t('ar', singular)].map(name => name.toLocaleLowerCase());
    // From the start of a word, so "room" does not mean every changing room and classroom.
    if (names.some(name => name === wanted || name.startsWith(wanted) || name.replace(/^ال/, '').startsWith(wanted))) from.forEach(category => hit.add(category));
  }
  return places.filter(place => hit.has(place.category));
}
