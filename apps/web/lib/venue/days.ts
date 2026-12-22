// Owns: calendar days of the venue (`YYYY-MM-DD` in `settings.timeZone`): which day it is there now, and whether a closure should have ended.
// Client safe. Tests: tests/unit/venue-closures.test.ts
import type { VenueClosure } from './types';

/** The day in the venue, whatever zone the server or the staff computer is in. */
export function dayIn(timeZone: string, now: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const part = (type: string) => parts.find(item => item.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
/** Its expected last day is over. It stays closed: only Reopen ends a closure (S13). */
export const isOverdue = (closure: Pick<VenueClosure, 'expectedEnd'>, today: string) => closure.expectedEnd < today;
