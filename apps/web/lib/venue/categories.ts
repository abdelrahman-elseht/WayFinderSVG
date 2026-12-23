// Owns: rules of `categories` in the venue file (the visitor's own list, two levels) and the publish step that forgets deleted points in it. Client safe. Contract: docs/DATA_CONTRACTS.md "Venue file"; decision D163.
// Does not own: the tree visitors see and search by name (../place-categories.ts) or the CMS tab (components/admin/venue/tabs/CategoriesTab.tsx).
// Tests: tests/unit/venue-categories.test.ts
import { pointPlaceId } from '../places';
import type { VenueCategory, VenueCategoryGroup } from './types';
import type { PublishStep } from './publish-steps';
import { LIMITS, RECORD_ID, type Checker } from './check';

const REF = /^(point:)?[\w-]{1,60}$/;

/** A room id must name a room when publishing; when reading, an unknown one is simply shown nowhere. A point's id is checked for shape only (see the step below). */
function checkRefs(value: unknown, check: Checker, id: string): string[] {
  const out = new Set<string>();
  for (const item of check.list(value, LIMITS.categoryPlaces)) {
    const ref = typeof item === 'string' ? item : '';
    if (!REF.test(ref)) check.fail('Invalid place', id, 'places');
    else { if (check.ctx.mode === 'published' && !ref.startsWith('point:')) check.room(ref, null, id); out.add(ref); }
  }
  return [...out];
}

export function checkCategories(value: unknown, check: Checker): VenueCategory[] {
  if (value === undefined) return [];
  const seen = new Set<string>();
  const node = (source: Record<string, unknown>): VenueCategoryGroup => {
    const id = check.id(source.id, RECORD_ID, seen);
    return { id, name: check.localized(source.name, LIMITS.name, 'both', id, 'name'), places: checkRefs(source.places, check, id) };
  };
  return check.list(value, LIMITS.categories).flatMap(item => {
    const source = check.record(item, ['id', 'name', 'places', 'groups']);
    if (!source) return [];
    const category = node(source);
    const groups = check.list(source.groups, LIMITS.groups).flatMap(entry => {
      const group = check.record(entry, ['id', 'name', 'places']);
      return group ? [node(group)] : [];
    });
    return [{ ...category, groups }];
  });
}

/** Deleting a point (the Points tab) must not stop a later publish: its place in a category goes with it. Point ids are never used again. */
export const dropDeletedPointsStep: PublishStep = async data => {
  if (!data.categories) return { data, problems: [] };
  const points = new Set(data.points.map(point => pointPlaceId(point.id)));
  const keep = (node: VenueCategoryGroup) => ({ ...node, places: node.places.filter(ref => !ref.startsWith('point:') || points.has(ref)) });
  return { data: { ...data, categories: data.categories.map(category => ({ ...keep(category), groups: category.groups.map(keep) })) }, problems: [] };
};
