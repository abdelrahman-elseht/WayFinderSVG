// Owns: the Web Worker entry. Wires route-worker-core.ts to postMessage and to fetch (the worker reads each floor's graph from the same
// /api/navigation/<floor> payload the page loads, so the main thread never serialises a graph for it).
// Does not own: any routing logic (route-worker-core.ts) or the page side (route-worker-client.ts).
import type { NavigationGraph } from '@wayfinding/map-engine';
import { createRouteWorkerCore, type WorkerRequest, type WorkerResponse } from './route-worker-core';

const scope = self as unknown as { postMessage(message: WorkerResponse): void; onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null };
const core = createRouteWorkerCore(
  message => scope.postMessage(message),
  async url => {
    const response = await fetch(url);
    if (!response.ok && response.status !== 409) throw new Error(`graph request failed: ${response.status}`);
    return (await response.json() as { bundle: { graph: NavigationGraph } }).bundle.graph;
  },
);
scope.onmessage = event => core.handle(event.data);
