// Owns: when each big screen last asked for /api/venue, kept in memory. Server only.
// Not stored on disk: after a restart every running screen reports again within its 5-minute check, and the CMS shows since when the server has been listening.
import { SCREEN_ID } from './venue/ids';

const MAX_SCREENS = 100;
export const SCREEN_QUIET_MS = 15 * 60_000;
type Presence = { since: number; seen: Map<string, number> };
// Route handlers and pages are bundled apart, so module state is not shared between them; the process object is.
const store = globalThis as unknown as { __wayfindingScreens?: Presence };
const presence = (): Presence => store.__wayfindingScreens ??= { since: Date.now(), seen: new Map() };

/** The address is public, so the id is checked and the list is capped: the one that has been quiet longest goes first. */
export function markScreenSeen(screenId: string | null, now = Date.now()): void {
  if (!screenId || !SCREEN_ID.test(screenId)) return;
  const { seen } = presence();
  seen.delete(screenId); seen.set(screenId, now);
  if (seen.size > MAX_SCREENS) seen.delete(seen.keys().next().value!);
}
export function screensSeen(): { since: number; screens: { id: string; lastSeen: number }[] } {
  const { since, seen } = presence();
  return { since, screens: [...seen].map(([id, lastSeen]) => ({ id, lastSeen })) };
}
export function resetScreenPresence(): void { delete store.__wayfindingScreens; }
