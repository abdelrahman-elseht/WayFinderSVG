// Owns: the venue file as a whole: validating all sections together and reading an older or newer file.
// Client safe, but it carries every validator: visitor components import types from here and values from ./public or ./ids. Section rules are in the sibling files; persistence is ../venue-store.ts.
import type { VenueClosure, VenueData, VenueProblem } from './types';
import { emptyVenue } from './public';
import { Checker, type CheckContext } from './check';
import { checkSettings } from './settings';
import { checkPoints, checkRetiredPointIds } from './points';
import { checkPlaces } from './places';
import { checkAds } from './ads';
import { checkOffers } from './offers';
import { checkCategories } from './categories';
import { checkRoomTags } from './room-tags';
import { checkClosures } from './closures';

export * from './types';
export { emptyVenue, EMPTY_PUBLIC_VENUE, publicVenue } from './public';
export { newId, VENUE_FLOORS, FACILITIES, LIMITS, SCREEN_ID, isDay, type CheckContext } from './check';

/** The same text for the same data whatever order the fields were written in, so a revision or an "unsaved" mark never depends on field order. */
export function stableText(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a < b ? -1 : 1)) : item);
}

export const VENUE_SECTIONS = ['settings', 'points', 'retiredPointIds', 'places', 'roomTags', 'ads', 'offers', 'categories'] as const satisfies readonly (keyof VenueData)[];

/** Checks every section and returns a clean copy with every problem found. The copy is safe to store only when there are no problems. */
export function checkVenue(value: unknown, ctx: CheckContext): { data: VenueData; problems: VenueProblem[] } {
  const source = (value && typeof value === 'object' && !Array.isArray(value) ? value : {}) as Record<string, unknown>;
  const problems: VenueProblem[] = [];
  const run = <T>(section: VenueProblem['section'], check: (checker: Checker) => T): T => { const checker = new Checker(section, ctx); const result = check(checker); problems.push(...checker.problems); return result; };
  const extra = Object.keys(source).filter(key => !(VENUE_SECTIONS as readonly string[]).includes(key));
  if (extra.length) problems.push({ section: 'settings', message: `Unknown section: ${extra.join(', ')}` });
  const settings = run('settings', check => checkSettings(source.settings, check));
  const retiredPointIds = run('retiredPointIds', check => checkRetiredPointIds(source.retiredPointIds, check));
  const categories = run('categories', check => checkCategories(source.categories, check));
  return {
    data: {
      settings, retiredPointIds,
      points: run('points', check => checkPoints(source.points, retiredPointIds, check)),
      places: run('places', check => checkPlaces(source.places, check)),
      roomTags: run('roomTags', check => checkRoomTags(source.roomTags, check)),
      ads: run('ads', check => checkAds(source.ads, check)),
      offers: run('offers', check => checkOffers(source.offers, check)),
      ...(categories.length ? { categories } : {}),
    },
    problems,
  };
}
export function checkVenueClosures(value: unknown, ctx: CheckContext): { closures: VenueClosure[]; problems: VenueProblem[] } {
  const checker = new Checker('closures', ctx);
  return { closures: checkClosures(value, checker), problems: checker.problems };
}

/** A file written before a section or a setting existed reads as if it held the default. */
export function withVenueDefaults(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const source = value as Record<string, unknown>; const base = emptyVenue();
  const settings = source.settings && typeof source.settings === 'object' ? { ...base.settings, ...source.settings } : base.settings;
  return { ...base, ...source, settings };
}
