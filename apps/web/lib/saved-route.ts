// Owns: the unfinished destination kept on the visitor's own phone (T308), so a second scan, which the camera opens in a new page, can offer to go on. Browser only, never sent.
// It holds a place id, one option and a time, for 2 hours. No storage (private mode, another browser) simply means no offer. A big screen never writes it.
// Tests: tests/unit/saved-route.test.ts
export type SavedRoute = { destinationId: string; accessibleOnly: boolean };
export const SAVED_ROUTE_MS = 2 * 60 * 60_000;
const KEY = 'wayfinding.route.v1';

export function saveRoute(route: SavedRoute, now = Date.now()): void {
  try { window.localStorage.setItem(KEY, JSON.stringify({ destinationId: route.destinationId, accessibleOnly: route.accessibleOnly, at: now })); } catch { /* no storage: no offer later */ }
}
export function forgetRoute(): void { try { window.localStorage.removeItem(KEY); } catch { /* nothing kept */ } }
export function savedRoute(now = Date.now()): SavedRoute | null {
  try {
    const value = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as { destinationId?: unknown; accessibleOnly?: unknown; at?: unknown } | null;
    // A time in the future means the clock was changed: how old it is cannot be known.
    if (value && typeof value.destinationId === 'string' && typeof value.at === 'number' && now >= value.at && now - value.at < SAVED_ROUTE_MS) return { destinationId: value.destinationId, accessibleOnly: value.accessibleOnly === true };
    if (value) forgetRoute();
  } catch { /* unreadable: as if nothing was kept */ }
  return null;
}
