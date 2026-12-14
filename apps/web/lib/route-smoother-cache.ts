// Owns: one route smoother per floor graph object (building it indexes the floor's walls and is the costly part of smoothing a route).
// Does not own: smoothing itself (packages/routing/src/visual-route.ts) or when it runs (WayfindingApp.tsx, floor-bundle-prefetch consumers).
// Keyed on graph identity: a new bundle object (publication, reload) gets a new smoother, as before.
import type { NavigationGraph } from '@wayfinding/map-engine';
import { createRouteSmoother } from '../../../packages/routing/src/visual-route';

type Smoother = ReturnType<typeof createRouteSmoother>;
const smoothers = new WeakMap<NavigationGraph, Smoother>();

export function routeSmootherFor(graph: NavigationGraph, floorId: string): Smoother {
  let smoother = smoothers.get(graph);
  if (!smoother) { smoother = createRouteSmoother(graph, { preservePolyline: floorId === '02' }); smoothers.set(graph, smoother); }
  return smoother;
}
