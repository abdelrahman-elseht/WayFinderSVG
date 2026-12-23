// Owns: the visitor's categories: the one function that turns places into the tree the place panel lists, and finding places by a category's name.
// The source is the published `categories` of the venue file (staff's own names, order and two levels, D163); with none, Room.category (plural names,
// fixed order) and the built-in lab groups (place-category-groups.ts, D172). Empty categories and groups are left out.
// Does not own: Room.category or its singular names, the saved list's rules (venue/categories.ts), which places are listed (listing-visibility.ts)
// or how the tree looks (components/search/, components/low-reach/RoomsPane.tsx).
// Tests: tests/unit/place-categories.test.ts
import type { Language, RoomCategory } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import { LAB_GROUPS } from './place-category-groups';
import type { VenueCategory } from './venue';

export interface CategoryNode<T> { id: string; name: { en: string; ar: string }; places: T[]; children?: CategoryNode<T>[] }
type Listed = { id: string; category: RoomCategory };

const ORDER = [
  ['laboratory', 'catLabs', 'categoryLaboratory', ['laboratory']], ['public', 'catPublic', 'categoryPublic', ['public']],
  ['office', 'catOffices', 'categoryOffice', ['office']], ['restroom', 'catToilets', 'categoryRestroom', ['restroom']],
  ['changing', 'catChanging', 'categoryChanging', ['changing']], ['classroom', 'catClassrooms', 'categoryClassroom', ['classroom']],
  ['service', 'catServices', 'categoryService', ['service']], ['other', 'catOther', 'categoryOther', ['other', 'circulation']],
] as const;

/** `own`: the published list. Places keep the order they came in. */
export function categoryTree<T extends Listed>(places: readonly T[], own?: readonly VenueCategory[]): CategoryNode<T>[] {
  const pick = (refs: readonly string[]) => { const wanted = new Set(refs); return places.filter(place => wanted.has(place.id)); };
  const groupsOf = (groups: readonly { id: string; name: { en: string; ar: string }; places: readonly string[] }[], from: readonly T[] = places) => {
    const children = groups.map(group => ({ id: group.id, name: group.name, places: pick(group.places).filter(place => from.includes(place)) })).filter(group => group.places.length);
    return children.length ? { children } : {};
  };
  if (!own?.length) return ORDER.flatMap(([id, key, , from]) => {
    const all = places.filter(place => (from as readonly RoomCategory[]).includes(place.category));
    return all.length ? [{ id, name: { en: t('en', key), ar: t('ar', key) }, places: all, ...(id === 'laboratory' ? groupsOf(LAB_GROUPS, all) : {}) }] : [];
  });
  return own.flatMap(category => {
    const all = pick([...category.places, ...category.groups.flatMap(group => group.places)]);
    return all.length ? [{ id: category.id, name: category.name, places: all, ...groupsOf(category.groups) }] : [];
  });
}

/** The tree as one flat list of choices, a group after its category, for a plain select. */
export function categoryChoices<T>(tree: readonly CategoryNode<T>[], language: Language): { id: string; label: string; places: T[] }[] {
  return tree.flatMap(node => [{ id: node.id, label: node.name[language], places: node.places },
    ...(node.children ?? []).map(child => ({ id: child.id, label: `${node.name[language]} · ${child.name[language]}`, places: child.places }))]);
}

/** A piece shorter than this is a name being typed, not a category. */
const SHORTEST = 3;
/** The places whose category is named by the query, in either language: staff's names first, then the built-in ones (plural or singular), so no word that found a place before stops finding it. */
export function placesInCategoryNamed<T extends Listed>(places: readonly T[], query: string, own?: readonly VenueCategory[]): T[] {
  const wanted = query.trim().toLocaleLowerCase();
  if (wanted.length < SHORTEST) return [];
  // From the start of a word, so "room" does not mean every changing room and classroom.
  const named = (names: string[]) => names.map(name => name.toLocaleLowerCase()).some(name => name === wanted || name.startsWith(wanted) || name.replace(/^ال/, '').startsWith(wanted));
  const hit = new Set<RoomCategory>();
  for (const [, key, singular, from] of ORDER) if (named([t('en', key), t('ar', key), t('en', singular), t('ar', singular)])) from.forEach(category => hit.add(category));
  const refs = new Set(own?.length ? own.flatMap(category => named([category.name.en, category.name.ar]) ? [category, ...category.groups].flatMap(node => node.places)
    : category.groups.flatMap(group => named([group.name.en, group.name.ar]) ? group.places : []))
    : LAB_GROUPS.flatMap(group => named([group.name.en, group.name.ar]) ? group.places : []));
  return [...places.filter(place => refs.has(place.id)), ...places.filter(place => !refs.has(place.id) && hit.has(place.category))];
}
