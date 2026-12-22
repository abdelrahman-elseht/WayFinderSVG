import { describe, expect, it } from 'vitest';
import type { NavigationGraph, Point } from '@wayfinding/map-engine';
import { findRoute, polylineLength } from '@wayfinding/routing';
import { attachPoints, createPointLinker, findPointLink, type LinkablePoint } from '../../packages/routing/src/attach-point';
import { createPolylineValidator } from '../../packages/routing/src/geometry-safety';
import { syntheticEdge, syntheticGraph, syntheticNode } from '../fixtures/routing';
import gfFloor from '../../data/buildings/B03/GF.json';
import gfGraph from '../../data/buildings/B03/GF.graph.json';
import firstFloor from '../../data/buildings/B03/01.json';
import firstGraph from '../../data/buildings/B03/01.graph.json';
import secondFloor from '../../data/buildings/B03/02.json';
import secondGraph from '../../data/buildings/B03/02.graph.json';

// SYNTHETIC TEST DATA ONLY: a corridor from (0,0) to (100,0), a bend up to (100,80), and a room door off the bend.
const hall: Point[] = [[-20, -40], [160, -40], [160, 120], [-20, 120]];
function corridor(walls: NavigationGraph['walls'] = [], overrides: Partial<NavigationGraph> = {}): NavigationGraph {
  const west = syntheticNode('west', [0, 0], { status: 'candidate' }), end = syntheticNode('end', [100, 80], { status: 'candidate' });
  const door = syntheticNode('door', [130, 80], { status: 'candidate', type: 'door', roomId: 'room' });
  const main = syntheticEdge(west, end, { id: 'main', status: 'candidate', accessibility: 'unknown', restriction: 'unknown', distance: 180, geometry: [[0, 0], [100, 0], [100, 80]] });
  const last = syntheticEdge(end, door, { id: 'last', status: 'candidate', pathType: 'door' });
  return syntheticGraph([west, end, door], [main, last], { routingPolicy: 'drawing-based', status: 'candidate', navigableAreas: [hall], walls, ...overrides });
}
const place = (graph: NavigationGraph, id: string, point: Point, options = {}): LinkablePoint => {
  const link = findPointLink(graph, point, options);
  if (!link) throw new Error(`${id} did not link`);
  return { id, floorId: 'TEST_F0', point, link };
};

describe('finding a link for a point without a block', () => {
  it('meets a straight edge at the nearest place, and either leg of a bend', () => {
    expect(findPointLink(corridor(), [40, 15])).toEqual({ edgeId: 'main', at: [40, 0] });
    expect(findPointLink(corridor(), [110, 50])).toEqual({ edgeId: 'main', at: [100, 50] });
    expect(findPointLink(corridor(), [112, -9])).toEqual({ edgeId: 'main', at: [100, 0] });
  });

  it('uses the node itself when the nearest place is at, or a hair from, the end of the edge', () => {
    expect(findPointLink(corridor(), [-8, 6])!.at).toEqual([0, 0]);
    expect(findPointLink(corridor(), [.3, 10])!.at).toEqual([0, 0]);
  });

  it('goes round a wall to the next edge that can be reached, and gives up when none can', () => {
    expect(findPointLink(corridor([[[20, 5], [90, 5]]]), [80, 20])).toEqual({ edgeId: 'main', at: [100, 20] });
    expect(findPointLink(corridor([[[20, 5], [90, 5]], [[90, 5], [90, 60]]]), [80, 20])).toBeNull();
  });

  it('refuses a point outside the walkable area, on a wall, or with invalid coordinates', () => {
    expect(findPointLink(corridor(), [40, -60])).toBeNull();
    expect(findPointLink(corridor([[[30, 15], [50, 15]]]), [40, 15])).toBeNull();
    expect(findPointLink(corridor(), [Number.NaN, 15])).toBeNull();
  });

  it('keeps the link a small distance from walls', () => {
    const beside = corridor([[[41.5, 2], [41.5, 30]]]);
    expect(findPointLink(beside, [40, 15], { clearance: 1 })).toEqual({ edgeId: 'main', at: [40, 0] });
    expect(findPointLink(beside, [40, 15], { clearance: 2 })).toBeNull();
  });

  it('must also clear the rounded walls that visitors receive', () => {
    const gapInFullWalls: NavigationGraph['walls'] = [[[0, 5], [39.96, 5]], [[40.04, 5], [95, 5]], [[95, 5], [95, 60]]];
    const closedByRounding: NavigationGraph['walls'] = [[[0, 5], [40, 5]], [[40, 5], [95, 5]], [[95, 5], [95, 60]]];
    const graph = corridor(gapInFullWalls);
    expect(findPointLink(graph, [40, 15], { clearance: 0 })).toEqual({ edgeId: 'main', at: [40, 0] });
    expect(findPointLink(graph, [40, 15], { clearance: 0, otherWalls: [closedByRounding] })).toBeNull();
  });

  it('leaves protected, closed and door edges alone, and edges that are not safe themselves', () => {
    expect(findPointLink(corridor(), [40, 15], { protectedEdgeIds: new Set(['main']) })).toBeNull();
    const closed = corridor(); closed.edges[0].restriction = 'closed';
    expect(findPointLink(closed, [40, 15])).toBeNull();
    expect(findPointLink(corridor(), [120, 90])!.edgeId).toBe('main');
    expect(findPointLink(corridor([[[70, -5], [70, 5]]]), [20, 15])).toBeNull();
  });

  it('skips path pieces that visitors cannot arrive at', () => {
    const graph = corridor();
    const a = syntheticNode('island-a', [30, 30], { status: 'candidate' }), b = syntheticNode('island-b', [60, 30], { status: 'candidate' });
    graph.nodes.push(a, b); graph.edges.push(syntheticEdge(a, b, { id: 'island', status: 'candidate' }));
    expect(findPointLink(graph, [45, 25])!.edgeId).toBe('island');
    expect(findPointLink(graph, [45, 25], { reachableFrom: ['door'] })).toEqual({ edgeId: 'main', at: [45, 0] });
  });
});

describe('attaching points to the graph', () => {
  it('routes to and from a point through the cut edge, and ends with an arrival', () => {
    const graph = corridor(), before = structuredClone(graph);
    const { graph: joined, nodeIds } = attachPoints(graph, [place(graph, 'atm', [40, 15])]);
    const route = findRoute(joined, 'door', nodeIds.get('atm')!);
    expect(route).toMatchObject({ status: 'ok', distance: 30 + 80 + 60 + 15, points: [[130, 80], [100, 80], [100, 0], [40, 0], [40, 15]] });
    expect(route.instructions.at(-1)!.type).toBe('arrival');
    expect(findRoute(joined, nodeIds.get('atm')!, 'door').instructions.at(-2)!.type).toBe('destination-left');
    expect(graph).toEqual(before);
    expect(joined.nodes.find(node => node.id === nodeIds.get('atm'))).toMatchObject({ status: 'candidate', point: [40, 15] });
    expect(joined.edges.find(edge => edge.id === 'venue-link-atm')).toMatchObject({ pathType: 'corridor', accessibility: 'unknown', status: 'candidate' });
    expect(findRoute(joined, 'door', nodeIds.get('atm')!, { accessibleOnly: true }).status).toBe('unavailable');
  });

  it('joins two points on one edge in either order, on both legs of the bend', () => {
    const graph = corridor();
    const near = place(graph, 'near', [30, 10]), far = place(graph, 'far', [110, 40]);
    for (const points of [[near, far], [far, near]]) {
      const { graph: joined, nodeIds } = attachPoints(graph, points);
      expect(joined.edges.filter(edge => edge.id.startsWith('main#')).map(edge => edge.distance)).toEqual([30, 110, 40]);
      expect(findRoute(joined, nodeIds.get('near')!, nodeIds.get('far')!)).toMatchObject({ status: 'ok', distance: 10 + 70 + 40 + 10 });
      expect(findRoute(joined, 'west', 'door')).toMatchObject({ status: 'ok', distance: 210 });
    }
  });

  it('lets two points facing each other share one place on the path', () => {
    const graph = corridor();
    const { graph: joined, nodeIds } = attachPoints(graph, [place(graph, 'a', [40, 15]), place(graph, 'b', [40, -15])]);
    expect(joined.edges.filter(edge => edge.id.startsWith('main#'))).toHaveLength(2);
    expect(findRoute(joined, nodeIds.get('a')!, nodeIds.get('b')!)).toMatchObject({ status: 'ok', distance: 30 });
  });

  it('gives a point on the path, or on a node, no link of its own', () => {
    const graph = corridor();
    const onPath = attachPoints(graph, [place(graph, 'qr', [40, .2])]);
    expect(findRoute(onPath.graph, 'west', onPath.nodeIds.get('qr')!)).toMatchObject({ status: 'ok', distance: 40 });
    const onNode = attachPoints(graph, [place(graph, 'qr', [0, 0])]);
    expect(onNode.nodeIds.get('qr')).toBe('west');
    expect(onNode.graph.edges).toEqual(graph.edges);
  });

  it('cuts exactly at a bend and keeps the direction of a one-way edge', () => {
    const graph = corridor(); graph.edges[0].bidirectional = false;
    const { graph: joined, nodeIds } = attachPoints(graph, [place(graph, 'corner', [112, -9])]);
    expect(joined.edges.slice(0, 2).map(edge => edge.geometry)).toEqual([[[0, 0], [100, 0]], [[100, 0], [100, 80]]]);
    expect(findRoute(joined, 'west', nodeIds.get('corner')!).status).toBe('ok');
    expect(findRoute(joined, 'door', nodeIds.get('corner')!).status).toBe('unavailable');
  });

  it('leaves out a point whose edge is gone or redrawn, or is on another floor, and returns the same graph for none', () => {
    const graph = corridor(), atm = place(graph, 'atm', [40, 15]);
    for (const point of [{ ...atm, link: { ...atm.link, edgeId: 'gone' } }, { ...atm, link: { ...atm.link, at: [40, 2] as Point } }, { ...atm, floorId: 'OTHER' }]) {
      const result = attachPoints(graph, [point]);
      expect(result.nodeIds.size).toBe(0);
      expect(result.graph).toBe(graph);
    }
    expect(attachPoints(graph, []).graph).toBe(graph);
  });
});

// TEST DATA ONLY: spots worked out from corridor edges below. None is the position of a real ATM, exit, desk, code or screen.
describe.each([['GF', gfFloor, gfGraph], ['01', firstFloor, firstGraph], ['02', secondFloor, secondGraph]] as const)('on the B03 floor %s graph', (floorId, floor, source) => {
  const graph = source as unknown as NavigationGraph;
  const roundedWalls = graph.walls.map(wall => wall.map(point => point.map(value => Math.round(value * 10) / 10))) as NavigationGraph['walls'];
  const lift = graph.nodes.find(node => node.type === 'elevator')!.id;
  const link = createPointLinker(graph, { otherWalls: [roundedWalls], reachableFrom: [lift] });
  const spots = graph.edges.filter(edge => edge.pathType === 'corridor' && edge.distance > 20).filter((_, i, all) => i % Math.ceil(all.length / 8) === 0).flatMap((edge, i) => {
    const [a, b] = edge.geometry, length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const point: Point = [(a[0] + b[0]) / 2 - (b[1] - a[1]) / length * 6, (a[1] + b[1]) / 2 + (b[0] - a[0]) / length * 6];
    const found = link(point);
    return found ? [{ id: `test-${i}`, floorId, point, link: found }] : [];
  });
  const options = { unsafeGeometry: floorId !== '02' };

  it('links test spots and reaches each one from the lift', () => {
    expect(spots.length).toBeGreaterThanOrEqual(4);
    for (const spot of spots) {
      const joined = attachPoints(graph, [spot]);
      expect(findRoute(joined.graph, lift, joined.nodeIds.get(spot.id)!, options).status, spot.id).toBe('ok');
      const own = joined.graph.edges.filter(edge => edge.id.startsWith('venue-link-') || edge.id.includes('#'));
      for (const walls of [graph.walls, roundedWalls]) {
        const safe = createPolylineValidator({ ...graph, walls });
        own.forEach(edge => expect(safe(edge.geometry), edge.id).toBe(true));
      }
    }
  });

  it('does not change the length of any sampled room-to-room route, even with every spot attached', () => {
    const { graph: joined } = attachPoints(graph, spots);
    const doors = [...new Set(floor.rooms.map(room => room.doorNodeId).filter(Boolean))] as string[];
    let compared = 0;
    doors.forEach((start, i) => doors.forEach((end, j) => {
      if (start === end || (i * doors.length + j) % 19) return;
      const before = findRoute(graph, start, end, options), after = findRoute(joined, start, end, options);
      expect(after.status).toBe(before.status);
      if (before.status !== 'ok') return;
      compared++;
      expect(Math.abs(after.distance - before.distance)).toBeLessThan(1e-6);
      expect(Math.abs(polylineLength(after.points) - polylineLength(before.points))).toBeLessThan(1e-6);
    }));
    expect(compared).toBeGreaterThan(20);
  }, 30_000);
});
