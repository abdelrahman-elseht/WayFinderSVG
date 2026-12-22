// Owns: what staff do to a closure (T801): close, change the expected last day or the reason, reopen. Each takes effect at once and leaves every draft alone.
// Server only. Does not own: storing (venue-store.ts), the rules of the fields (venue/closures.ts), HTTP (app/api/admin/venue/closures).
// Tests: tests/unit/venue-closures.test.ts
import type { RoutingClosure } from '../../../packages/routing/src/apply-closures';
import { closureTargetProblem, type ClosableFloor } from './closure-targets';
import { publishedFloorBundles } from './published-floors';
import { checkVenueClosures, isDay, newId, type VenueClosure, type VenueProblem, type VenueState } from './venue';
import { dayIn } from './venue/days';
import { readVenueState, updateClosures, VenueProblemsError } from './venue-store';

export class ClosureGoneError extends Error { constructor() { super('This was already reopened. Reload to see what is closed now.'); } }

type Draft = Record<string, unknown>;
const problem = (message: string, field: string, id?: string): VenueProblem => ({ section: 'closures', message, field, ...(id && { id }) });

/** A new expected day cannot be over already: the closure would be overdue from its first minute. */
async function checkDay(value: unknown, now: Date, id?: string): Promise<void> {
  const today = dayIn((await readVenueState()).published.settings.timeZone, now);
  if (isDay(value) && value < today) throw new VenueProblemsError([problem('Choose today or a later day', 'expectedEnd', id)]);
}

export async function closePlace(input: Draft, now = new Date(), floors: () => Promise<readonly ClosableFloor[]> = publishedFloorBundles): Promise<VenueState> {
  const { kind, transitionId, floorId, area, reason, expectedEnd } = input;
  const place = kind === 'corridor' ? { floorId, area } : { transitionId };
  const make = (id: string) => ({ id, kind, reason, expectedEnd, createdAt: now.toISOString(), ...place });
  // Shape first, so the map check below gets real numbers.
  const { closures: [closure], problems } = checkVenueClosures([make('new')], { mode: 'published' });
  if (problems.length) throw new VenueProblemsError(problems);
  await checkDay(expectedEnd, now);
  const wrong = closureTargetProblem(closure as RoutingClosure, await floors());
  if (wrong) throw new VenueProblemsError([problem(wrong, closure.kind === 'corridor' ? 'area' : 'transitionId')]);
  return updateClosures(current => [...current, { ...closure, id: newId(current.map(item => item.id)) }]);
}

export async function changeClosure(id: unknown, input: Draft, now = new Date()): Promise<VenueState> {
  if (input.expectedEnd !== undefined) await checkDay(input.expectedEnd, now, String(id));
  return updateClosures(current => {
    if (!current.some(item => item.id === id)) throw new ClosureGoneError();
    return current.map(item => item.id === id ? { ...item, ...(input.expectedEnd !== undefined && { expectedEnd: input.expectedEnd }), ...(input.reason !== undefined && { reason: input.reason }) } as VenueClosure : item);
  });
}

/** Asked twice, for example by two people, the second changes nothing. */
export const reopenPlace = (id: unknown): Promise<VenueState> => updateClosures(current => current.filter(item => item.id !== id));
