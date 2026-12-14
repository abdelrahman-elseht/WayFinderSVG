// Owns: browser-side prefetch of /api/navigation/<floor> payloads into memory, and the smoother warm-up for their graphs.
// Does not own: what is done with a payload (WayfindingApp.tsx ensureFloorBundle validates it and puts it in state).
// A prefetched payload is NOT a loaded floor: routing still sees only floors that ensureFloorBundle has taken, so route graphs are unchanged.
import type { FloorBundle } from '@wayfinding/map-engine';
import { enqueueIdle } from './idle-queue';

export type FloorPayload = { status: number; payload: { revision?: string; bundle?: FloorBundle } };
const pending = new Map<string, Promise<FloorPayload>>();

/** Fetches the body now, parses it in an idle slice (a 1.7 MB parse is one long task otherwise). */
export function prefetchFloorPayload(url: string, onParsed?: (value: FloorPayload) => void): void {
  if (pending.has(url)) return;
  const request = fetch(url).then(async response => {
    const text = await response.text();
    return new Promise<FloorPayload>((resolve, reject) => {
      enqueueIdle({ key: `parse:${url}`, step: () => {
        try { resolve({ status: response.status, payload: JSON.parse(text) }); } catch (error) { reject(error); }
        return true;
      } });
    });
  });
  pending.set(url, request);
  request.then(value => onParsed?.(value), () => {});
  // A failed prefetch is forgotten, so the real request retries.
  request.catch(() => { if (pending.get(url) === request) pending.delete(url); });
}

/** The in-flight or finished prefetch for this exact URL, handed over once. */
export function takePrefetchedFloorPayload(url: string): Promise<FloorPayload> | undefined {
  const request = pending.get(url);
  if (request) pending.delete(url);
  return request;
}
