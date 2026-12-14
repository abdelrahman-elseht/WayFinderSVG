// Covers apps/web/lib/route-prep.ts: speculative preparation of a selected room fills the same caches the real route path reads, so the
// real path gets the identical result objects, and those equal a fresh, non-cached computation.
import { describe, expect, it } from 'vitest';
import type { FloorBundle, NavigationEdge, NavigationGraph, NavigationNode, Point } from '@wayfinding/map-engine';
import { findRoute } from '@wayfinding/routing';
import { createRouteSmoother, routeProtectedPoints } from '../../packages/routing/src/visual-route';
import { routePlaybackPlan } from '../../apps/web/components/routePlayback';
import { multiFloorNavigation, routeGraphForTransition } from '../../apps/web/lib/multi-floor-navigation';
import { findRouteCached, hasCachedRoute, hasSmoothedPart, smoothPartCached, speculationSteps, verticalTransitionOptions } from '../../apps/web/lib/route-prep';

const area = (left: number, right: number): Point[] => [[left, -2], [right, -2], [right, 2], [left, 2]];
function node(id: string, floorId: 'GF' | '01', point: Point, type: NavigationNode['type'] = 'junction'): NavigationNode {
  return { id, buildingId: 'B03', floorId, point, type, status: 'candidate',
    ...(type === 'elevator' ? { transitionId: 'B03-transition-synthetic', transitionName: 'Synthetic lift', transitionAccessibility: 'confirmed' as const, transitionRestriction: 'open' as const } : {}) };
}
function edge(from: NavigationNode, to: NavigationNode): NavigationEdge {
  return { id: `${from.id}-${to.id}`, from: from.id, to: to.id, floorId: from.floorId, pathType: 'corridor', distance: Math.hypot(to.point[0] - from.point[0], to.point[1] - from.point[1]),
    distanceUnit: 'map-unit', accessibility: 'confirmed', restriction: 'open', status: 'candidate', bidirectional: true, geometry: [from.point, to.point] };
}
function bundle(floorId: 'GF' | '01', nodes: NavigationNode[], edges: NavigationEdge[]): FloorBundle {
  const graph: NavigationGraph = { routingPolicy: 'drawing-based', nodes, edges, metersPerUnit: null, calibrationStatus: 'unknown', navigableAreas: [area(-1, 41)], walls: [], status: 'candidate' };
  return { floorData: { floor: { id: floorId, level: floorId === 'GF' ? 0 : 1 } } as FloorBundle['floorData'], graph, contents: [] } as FloorBundle;
}
const drain = (generator: Generator<void>) => { let units = 0; while (!generator.next().done) units++; return units; };

describe('speculative route preparation', () => {
  const start = node('gf-start', 'GF', [0, 0]); const mid = node('gf-mid', 'GF', [10, 0]); const room = node('gf-room', 'GF', [20, 3]);
  const lift = node('gf-lift', 'GF', [30, 0], 'elevator'); const upLift = node('f1-lift', '01', [30, 0], 'elevator'); const upRoom = node('f1-room', '01', [38, 2]);
  const ground = bundle('GF', [start, mid, room, lift], [edge(start, mid), edge(mid, room), edge(mid, lift)]);
  const first = bundle('01', [upLift, upRoom], [edge(upLift, upRoom)]);
  const options = { accessibleOnly: false, unsafeGeometry: true };

  it('same floor: the real path finds the speculative route and smoothed parts, equal to a fresh computation', () => {
    const bundles = [ground];
    const units = drain(speculationSteps({ bundles, startFloorId: 'GF', startNode: start.id, destinationFloorId: 'GF', destinationNode: room.id, accessibleOnly: false }));
    expect(units).toBeGreaterThan(1); // sliced: the route, then each part
    expect(hasCachedRoute(ground.graph, start.id, room.id, options)).toBe(true);
    const cached = findRouteCached(ground.graph, start.id, room.id, options);
    expect(cached).toBe(findRouteCached(ground.graph, start.id, room.id, options));
    expect(cached).toEqual(findRoute(ground.graph, start.id, room.id, options));
    expect(cached.status).toBe('ok');
    for (const part of routePlaybackPlan(ground.graph, cached)) {
      expect(hasSmoothedPart(part, cached, ground.graph)).toBe(true);
      const fresh = createRouteSmoother(ground.graph, { preservePolyline: false })(part.points, { protectedPoints: routeProtectedPoints(ground.graph, cached) });
      expect(smoothPartCached(ground.graph, part, cached)).toEqual(fresh);
    }
  });

  it('cross floor: prepares the merged graph, every available transition and its smoothed parts', () => {
    const bundles = [ground, first];
    const units = drain(speculationSteps({ bundles, startFloorId: 'GF', startNode: start.id, destinationFloorId: '01', destinationNode: upRoom.id, accessibleOnly: false }));
    expect(units).toBeGreaterThan(3);
    const merged = multiFloorNavigation(bundles);
    const choices = verticalTransitionOptions(merged, 'GF', '01', undefined);
    expect(choices.map(choice => choice.transitionId)).toEqual(['B03-transition-synthetic']);
    const graph = routeGraphForTransition(merged, choices[0].transitionId);
    expect(hasCachedRoute(graph, start.id, upRoom.id, options)).toBe(true);
    const cached = findRouteCached(graph, start.id, upRoom.id, options);
    expect(cached.status).toBe('ok');
    expect(cached).toEqual(findRoute(graph, start.id, upRoom.id, options));
    for (const part of routePlaybackPlan(graph, cached)) expect(hasSmoothedPart(part, cached, bundles.find(item => item.floorData.floor.id === part.floorId)!.graph)).toBe(true);
  });

  it('respects the accessible-only filter in its cache key and does nothing without a start or destination node', () => {
    drain(speculationSteps({ bundles: [ground], startFloorId: 'GF', startNode: start.id, destinationFloorId: 'GF', destinationNode: lift.id, accessibleOnly: true }));
    expect(hasCachedRoute(ground.graph, start.id, lift.id, { accessibleOnly: true, unsafeGeometry: true })).toBe(true);
    expect(hasCachedRoute(ground.graph, start.id, lift.id, { accessibleOnly: false, unsafeGeometry: true })).toBe(false);
    expect(drain(speculationSteps({ bundles: [ground], startFloorId: 'GF', startNode: null, destinationFloorId: 'GF', destinationNode: lift.id, accessibleOnly: false }))).toBe(0);
  });

  it('is cancelled by simply not advancing it (no work happens until a step is taken)', () => {
    const fresh = bundle('GF', [start, mid, room], [edge(start, mid), edge(mid, room)]);
    const generator = speculationSteps({ bundles: [fresh], startFloorId: 'GF', startNode: start.id, destinationFloorId: 'GF', destinationNode: room.id, accessibleOnly: false });
    expect(hasCachedRoute(fresh.graph, start.id, room.id, options)).toBe(false);
    generator.next();
    generator.return(undefined);
    expect(generator.next().done).toBe(true);
  });
});
