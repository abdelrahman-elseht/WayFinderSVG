// Covers apps/web/lib/point-graph.ts and point-linking.ts: points never change a route between two rooms (status, length, line and instructions), a
// point works as start and as destination on every floor and between floors, and the route worker computes the same result as the page.
import { beforeAll, describe, expect, it } from 'vitest';
import { createMapRegistry, type FloorBundle, type Point, type RouteResult } from '@wayfinding/map-engine';
import { findRoute, graphFingerprint } from '@wayfinding/routing';
import type { LinkablePoint } from '../../packages/routing/src/attach-point';
import { multiFloorNavigation, protectedLinkEdgeIds, reviewedLiftPair, routeGraphForTransition } from '../../apps/web/lib/multi-floor-navigation';
import { routeEnds } from '../../apps/web/lib/point-graph';
import { pointLinkerFor } from '../../apps/web/lib/point-linking';
import { publicNavigationBundle } from '../../apps/web/lib/public-navigation-bundle';
import { findRouteCached, hasCachedRoute, speculationFloorIds, speculationSteps, verticalTransitionOptions } from '../../apps/web/lib/route-prep';
import { speculate, unsafeGeometryFor, type RouteJob, type SpeculatedRoute } from '../../apps/web/lib/route-worker/route-worker-core';
import floor from '../../data/buildings/B03/GF.json';
import graph from '../../data/buildings/B03/GF.graph.json';
import content from '../../content/B03/GF.json';
import firstFloor from '../../data/buildings/B03/01.json';
import firstGraph from '../../data/buildings/B03/01.graph.json';
import firstContent from '../../content/B03/01.json';
import secondFloor from '../../data/buildings/B03/02.json';
import secondGraph from '../../data/buildings/B03/02.graph.json';
import secondContent from '../../content/B03/02.json';

const IDS = ['GF', '01', '02'];
const registry = createMapRegistry([
  { floorData: floor, graph, contents: content, allowUnsafeGeometry: true },
  { floorData: firstFloor, graph: firstGraph, contents: firstContent, allowUnsafeGeometry: true },
  { floorData: secondFloor, graph: secondGraph, contents: secondContent },
] as never);
const sources = IDS.map(id => registry.getFloor('B03', id)!);
/** What the page and the worker hold: rounded walls. Links are worked out on the full ones. */
const bundles: FloorBundle[] = sources.map(publicNavigationBundle);
const bundleOf = (id: string) => bundles[IDS.indexOf(id)];
const graphs = new Map(IDS.map(id => [id, structuredClone(bundleOf(id).graph)]));
const doorsOf = (id: string) => [...new Set(bundleOf(id).floorData.rooms.map(room => room.doorNodeId).filter((node): node is string => !!node))];

// TEST DATA ONLY: spots beside corridor edges, worked out below. None is the position of a real ATM, exit, desk, code or screen.
const spots = new Map<string, LinkablePoint[]>();
beforeAll(() => {
  for (const source of sources) {
    const floorId = source.floorData.floor.id, link = pointLinkerFor(source);
    spots.set(floorId, source.graph.edges.filter(edge => edge.pathType === 'corridor' && edge.distance > 25).flatMap((edge, i) => {
      const [a, b] = edge.geometry, length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const point: Point = [(a[0] + b[0]) / 2 - (b[1] - a[1]) / length * 5, (a[1] + b[1]) / 2 + (b[0] - a[0]) / length * 5];
      const found = link(point);
      return found ? [{ id: `test-${floorId}-${i}`, floorId, point, link: found }] : [];
    }).filter((_, i, all) => i % Math.ceil(all.length / 4) === 0));
  }
});

/** Each lift or escalator option's route, or the one same-floor route, as WayfindingApp computes it. */
function routes(startFloorId: string, destinationFloorId: string, ends: Parameters<typeof routeEnds>[1]): RouteResult[] {
  const options = { accessibleOnly: false, unsafeGeometry: unsafeGeometryFor(startFloorId, destinationFloorId) };
  if (startFloorId === destinationFloorId) {
    const on = routeEnds(bundleOf(startFloorId).graph, ends);
    return [findRouteCached(on.graph, on.startNode, on.destinationNode, options)];
  }
  const on = routeEnds(multiFloorNavigation(speculationFloorIds(IDS, startFloorId, destinationFloorId).map(bundleOf)), ends);
  return verticalTransitionOptions(on.graph, startFloorId, destinationFloorId, reviewedLiftPair(startFloorId, destinationFloorId))
    .map(option => findRouteCached(routeGraphForTransition(on.graph, option.transitionId), on.startNode, on.destinationNode, options));
}
const rooms = (startNode: string | null, destinationNode: string | null) => ({ startNode, destinationNode });

describe('routes between two rooms', () => {
  it('use the graph they were given, whatever points exist', () => {
    for (const bundle of bundles) expect(routeEnds(bundle.graph, rooms('a', 'b'))).toEqual({ graph: bundle.graph, startNode: 'a', destinationNode: 'b' });
    expect(routeEnds(bundles[0].graph, rooms('a', 'b')).graph).toBe(bundles[0].graph);
  });

  it('keep their status, length, line and instructions after points were attached and routed on every floor', () => {
    const sample = (from: string, to: string, step: number) => doorsOf(from).flatMap((start, i) => doorsOf(to).flatMap((end, j) =>
      start !== end && (i * doorsOf(to).length + j) % step === 0 ? [[from, to, start, end] as const] : []));
    const pairs = [...sample('GF', 'GF', 53), ...sample('01', '01', 53), ...sample('02', '02', 13), ...sample('GF', '01', 149), ...sample('01', '02', 97), ...sample('02', 'GF', 97)];
    const options = (from: string, to: string) => ({ accessibleOnly: false, unsafeGeometry: unsafeGeometryFor(from, to) });
    // Straight from the source graphs, without point-graph.ts.
    const before = pairs.map(([from, to, start, end]) => findRoute(from === to ? bundleOf(from).graph : multiFloorNavigation(speculationFloorIds(IDS, from, to).map(bundleOf)), start, end, options(from, to)));
    const prints = bundles.map(bundle => graphFingerprint(bundle.graph));
    for (const id of IDS) for (const point of spots.get(id)!) routes(id, id, { ...rooms(doorsOf(id)[0], null), destinationPoint: point });
    expect(bundles.map(bundle => graphFingerprint(bundle.graph))).toEqual(prints);
    let ok = 0;
    pairs.forEach(([from, to, start, end], i) => {
      const base = from === to ? bundleOf(from).graph : multiFloorNavigation(speculationFloorIds(IDS, from, to).map(bundleOf));
      const on = routeEnds(base, rooms(start, end));
      const after = findRoute(on.graph, on.startNode, on.destinationNode, options(from, to));
      if (after.status === 'ok') ok++;
      expect(after).toEqual(before[i]); // the whole result: status, distance, points, instructions
    });
    expect(ok).toBeGreaterThan(50);
  }, 60_000);
});

describe('routes that start or end at a point', () => {
  it('work in both directions on every floor and between every two floors', () => {
    for (const from of IDS) for (const to of IDS) {
      const start = spots.get(from)![0], destination = spots.get(to)!.at(-1)!;
      for (const [a, b, x, y] of [[from, to, start, destination], [to, from, destination, start]] as const) {
        const found = routes(a, b, { ...rooms(null, null), startPoint: x, destinationPoint: y });
        expect(found.length, `${a} to ${b}`).toBeGreaterThan(0);
        for (const route of found) {
          expect(route.status, `${a} to ${b}`).toBe('ok');
          expect(route.points[0]).toEqual(x.point);
          expect(route.points.at(-1)).toEqual(y.point);
          expect(route.instructions.at(-1)!.type).toBe('arrival');
        }
      }
    }
  }, 60_000);

  it('give the same graph object when asked again, so the route caches are found', () => {
    const ends = { ...rooms(doorsOf('01')[3], null), destinationPoint: spots.get('01')![0] };
    const again = { ...ends, destinationPoint: structuredClone(ends.destinationPoint) };
    expect(routeEnds(bundleOf('01').graph, again).graph).toBe(routeEnds(bundleOf('01').graph, ends).graph);
  });

  it('have no node when the path under the point has been redrawn, so the route is unavailable', () => {
    const stale = { ...spots.get('GF')![0], link: { edgeId: 'removed', at: [0, 0] as Point } };
    expect(routes('GF', 'GF', { ...rooms(doorsOf('GF')[0], null), destinationPoint: stale })[0].status).toBe('unavailable');
  });

  it('are the same from the route worker and from the page, and the page finds them prepared', () => {
    const jobs: Omit<RouteJob, 'id' | 'floorIds'>[] = [
      { startFloorId: 'GF', destinationFloorId: 'GF', ...rooms(doorsOf('GF')[0], null), destinationPoint: spots.get('GF')![1], accessibleOnly: false },
      { startFloorId: '02', destinationFloorId: '02', ...rooms(null, doorsOf('02')[4]), startPoint: spots.get('02')![0], accessibleOnly: false },
      { startFloorId: 'GF', destinationFloorId: '01', ...rooms(null, null), startPoint: spots.get('GF')![0], destinationPoint: spots.get('01')![1], accessibleOnly: false },
      { startFloorId: '01', destinationFloorId: '02', ...rooms(null, doorsOf('02')[2]), startPoint: spots.get('01')![2], accessibleOnly: false },
    ];
    jobs.forEach((job, id) => {
      const fromWorker: SpeculatedRoute[] = [];
      const message = structuredClone({ ...job, id, floorIds: speculationFloorIds(IDS, job.startFloorId, job.destinationFloorId) });
      for (const _ of speculate(graphs, message, result => fromWorker.push(result)));
      const expected = routes(job.startFloorId, job.destinationFloorId, job);
      expect(fromWorker.map(result => result.route)).toEqual(expected);
      expect(expected.every(route => route.status === 'ok')).toBe(true);
    });
    const fresh = bundles.map(bundle => ({ ...bundle, graph: { ...bundle.graph } }));
    const input = { bundles: fresh, ...jobs[0] };
    for (const _ of speculationSteps(input));
    const on = routeEnds(fresh[0].graph, input);
    expect(hasCachedRoute(on.graph, on.startNode, on.destinationNode, { accessibleOnly: false, unsafeGeometry: true })).toBe(true);
  }, 60_000);
});

describe('linking in this building', () => {
  it('never cuts the lift connector that lift routes remove by its id', () => {
    const [id] = protectedLinkEdgeIds, source = sources[1];
    const edge = source.graph.edges.find(item => item.id === id)!;
    expect(edge).toBeDefined();
    const [a, b] = edge.geometry;
    const middle: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    expect(pointLinkerFor(source)(middle)?.edgeId).not.toBe(id);
  });
});
