'use client';
// Owns: when the page counts a visit and a started route (T603, D122). Draws nothing.
// Does not own: sending (lib/track.ts). The search and facility counts are sent where the visitor presses.
import { useEffect, useRef } from 'react';
import { setTrackSource, track } from '../lib/track';
import { usePageRole } from './venue/VenueProvider';

export const PHONE_SESSION_KEY = 'wayfinding:last-session';
export const PHONE_SESSION_MS = 2 * 60 * 60_000;
const INPUTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;

/** At most one visit per phone in two hours. The time stays on the phone. */
function phoneIsNew(now = Date.now()): boolean {
  try {
    const last = Number(window.localStorage.getItem(PHONE_SESSION_KEY) ?? 0);
    window.localStorage.setItem(PHONE_SESSION_KEY, String(now));
    return !(last > 0 && now - last >= 0 && now - last < PHONE_SESSION_MS);
  } catch { return true; }
}

export type ScannedCode = { type: 'qr-scan' | 'handoff'; item: string };
/** Loading the same page again is not another scan. The camera always opens a new page. */
const isReload = () => (performance.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'reload';

export function UsageTracking({ resetMarker, startedRoute, scanned = null }: { /** The code that opened this page (feature 3). */ scanned?: ScannedCode | null; /** Changes with every reset. */ resetMarker: string; /** Destination of the route on the map, or null while there is no route. */ startedRoute: { destinationId: string | null; ready: boolean } }) {
  const kind = usePageRole()?.kind ?? null;
  // Declared first, so the source is set before the effects below count anything.
  useEffect(() => { setTrackSource(kind === null ? null : kind === 'screen' ? 'screen' : 'phone'); }, [kind]);
  useEffect(() => { if (kind === 'visitor' && phoneIsNew()) track('session'); }, [kind]);
  // A screen: the first input after the page opened or was reset is a new visitor.
  useEffect(() => {
    if (kind !== 'screen') return;
    const stop = () => { for (const name of INPUTS) window.removeEventListener(name, first, { capture: true }); };
    const first = () => { stop(); track('session'); };
    for (const name of INPUTS) window.addEventListener(name, first, { capture: true, passive: true });
    return stop;
  }, [kind, resetMarker]);
  // One count per chosen destination: replaying it, or changing the start or the lift, is not another one.
  // A route handed over by a screen was counted there: here it is a `handoff`, not a second route.
  const counted = useRef<string | null>(scanned?.type === 'handoff' ? scanned.item : null);
  const scanSent = useRef(false);
  useEffect(() => { if (kind && scanned && !scanSent.current) { scanSent.current = true; if (!isReload()) track(scanned.type, scanned.item); } }, [kind, scanned]);
  const { destinationId, ready } = startedRoute;
  useEffect(() => {
    if (!destinationId) { counted.current = null; return; }
    if (ready && kind && counted.current !== destinationId) { counted.current = destinationId; track('route-start', destinationId); }
  }, [destinationId, ready, kind]);
  return null;
}
