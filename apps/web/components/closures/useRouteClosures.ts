'use client';
// Owns: which closures the shown route uses (rule 10). A new route always gets the latest. One that is already on screen keeps those it was drawn with:
// it never changes by itself, and the app tells the visitor when a newer closure lies on it.
// Does not own: fetching closures (venue/VenueProvider.tsx) or what is said (MaintenanceDialog.tsx).
import { useEffect, useRef, useState } from 'react';
import { cancelIdle, enqueueIdle } from '../../lib/idle-queue';
import type { NearestInput } from '../../lib/nearest-place';
import { similarPlaces } from '../../lib/similar-places';
import type { PublicClosure } from '../../lib/venue';

/** `routeId` changes with every new request; `shown.current` is set by the app once it knows whether a route is on screen. */
export function useRouteClosures(latest: readonly PublicClosure[], routeId: string) {
  const held = useRef({ routeId, closures: latest });
  const shown = useRef(false);
  if (!shown.current || held.current.routeId !== routeId) held.current = { routeId, closures: latest };
  return { closures: held.current.closures, shown };
}

/** The ids of the similar places for `key`, worked out in idle slices; null until they are known. `input` is read when `ready`. */
export function useSimilarPlaces(key: string | null, ready: boolean, input: () => NearestInput): readonly string[] | null {
  const [found, setFound] = useState<{ key: string; ids: string[] } | null>(null);
  const read = useRef(input); read.current = input;
  useEffect(() => {
    if (!key || !ready) return;
    const steps = similarPlaces(read.current());
    enqueueIdle({ key: 'similar-places', step: () => {
      const next = steps.next();
      if (next.done) setFound({ key, ids: next.value });
      return next.done === true;
    } }, true);
    return () => cancelIdle('similar-places');
  }, [key, ready]);
  return key && found?.key === key ? found.ids : null;
}
