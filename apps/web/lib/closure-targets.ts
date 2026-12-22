// Owns: what staff can close on the published maps (T801, T806): each lift and escalator by name, side and direction, and the walking paths an area shuts.
// Used by the CMS tab and by the server, so both refuse the same things. Client safe.
// Does not own: storing a closure (venue-closures.ts), or which places it cuts off (closure-impact.ts).
// Tests: tests/unit/venue-closures.test.ts
import type { FloorBundle, Localized, NavigationEdge, NavigationGraph, Point } from '@wayfinding/map-engine';
import { closedEdges, type RoutingClosure } from '../../../packages/routing/src/apply-closures';
import { landingNames, type LandingName } from './landing-names';

export type ClosableFloor = Pick<FloorBundle, 'floorData' | 'graph'>;
export interface ClosableLanding {
  transitionId: string; kind: 'lift' | 'escalator'; name: Localized;
  side?: LandingName['side']; direction?: LandingName['direction'];
  /** The floors it stops at, in the order given. */
  floorIds: string[];
}

/** Every lift, then every escalator, that stops at two floors or more. */
export function closableLandings(floors: readonly ClosableFloor[]): ClosableLanding[] {
  const found = new Map<string, ClosableLanding>();
  for (const { floorData, graph } of floors) {
    const names = landingNames({ nodes: graph.nodes, features: floorData.mapFeatures ?? [] });
    for (const node of graph.nodes) {
      const info = names.get(node.id);
      if (!info || !node.transitionId) continue;
      const known = found.get(node.transitionId);
      if (!known) found.set(node.transitionId, { transitionId: node.transitionId, kind: info.type === 'elevator' ? 'lift' : 'escalator', name: info.name, ...(info.side && { side: info.side }), ...(info.direction && { direction: info.direction }), floorIds: [floorData.floor.id] });
      else if (!known.floorIds.includes(floorData.floor.id)) known.floorIds.push(floorData.floor.id);
    }
  }
  const all = [...found.values()].filter(item => item.floorIds.length > 1);
  return [...all.filter(item => item.kind === 'lift'), ...all.filter(item => item.kind === 'escalator')];
}

/** The paths of a floor that an area shuts. None: closing it would change nothing. */
export function pathsInArea(graph: NavigationGraph, floorId: string, area: Point[]): NavigationEdge[] {
  if (area.length < 3) return [];
  const closed = closedEdges(graph, [{ id: 'area', kind: 'corridor', floorId, area }]);
  return graph.edges.filter(edge => closed.has(edge.id));
}

/** Why this cannot be closed on the published maps, or null. */
export function closureTargetProblem(closure: RoutingClosure, floors: readonly ClosableFloor[]): string | null {
  if (closure.kind !== 'corridor') return closableLandings(floors).some(item => item.transitionId === closure.transitionId && item.kind === closure.kind) ? null
    : 'This lift or escalator is not on the published map';
  const floor = floors.find(item => item.floorData.floor.id === closure.floorId);
  return floor && pathsInArea(floor.graph, closure.floorId, closure.area).length ? null : 'This area touches no walking path, so nothing would close. Draw it across a path';
}
