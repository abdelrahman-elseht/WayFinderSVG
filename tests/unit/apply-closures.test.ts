// T802: which edges a closure shuts, on a small made-up floor plan. The real maps are in tests/integration/closures.test.ts.
import { describe, expect, it } from 'vitest';
import type { NavigationGraph, Point } from '@wayfinding/map-engine';
import { findRoute } from '@wayfinding/routing';
import { applyClosures, closedEdges, insideArea, lineTouchesArea, type RoutingClosure } from '../../packages/routing/src/apply-closures';
import { attachPoints } from '../../packages/routing/src/attach-point';
import { syntheticEdge, syntheticGraph, syntheticNode } from '../fixtures/routing';

const [a, b, c, d] = ([['a', [0, 0]], ['b', [100, 0]], ['c', [0, 80]], ['d', [100, 80]]] as [string, Point][]).map(([id, at]) => syntheticNode(id, at));
/** A square with a short way (top) and a long way (left, bottom, right) from a to b. */
const graph = syntheticGraph([a, b, c, d], [syntheticEdge(a, b, { id: 'top' }), syntheticEdge(a, c, { id: 'left' }), syntheticEdge(c, d, { id: 'bottom' }), syntheticEdge(d, b, { id: 'right' })],
  { routingPolicy: 'drawing-based', status: 'candidate', navigableAreas: [[[-10, -10], [110, -10], [110, 90], [-10, 90]]] });
const box = (x: number, y: number, w: number, h: number): Point[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const corridor = (area: Point[], floorId = 'TEST_F0'): RoutingClosure => ({ id: 'c1', kind: 'corridor', floorId, area });
const route = (g: NavigationGraph) => findRoute(g, 'a', 'b', { unsafeGeometry: true });

describe('a closed area', () => {
  it('shuts an edge that crosses it with no end inside, and the route goes round', () => {
    expect(route(graph).edgeIds).toEqual(['top']);
    const closed = applyClosures(graph, [corridor(box(45, -5, 10, 10))]);
    expect([...closedEdges(graph, [corridor(box(45, -5, 10, 10))])]).toEqual([['top', 'c1']]);
    expect(route(closed).edgeIds).toEqual(['left', 'bottom', 'right']);
  });
  it('shuts an edge that only touches its border or ends inside, and leaves the other floor alone', () => {
    expect([...closedEdges(graph, [corridor(box(40, 0, 20, 20))]).keys()]).toEqual(['top']);
    expect([...closedEdges(graph, [corridor(box(-5, 75, 10, 10))]).keys()]).toEqual(['left', 'bottom']);
    expect(closedEdges(graph, [corridor(box(45, -5, 10, 10), 'B')]).size).toBe(0);
    expect(closedEdges(graph, [corridor(box(40, 20, 20, 20))]).size).toBe(0);
  });
  it('is tested on each piece of an edge that a point cut in two', () => {
    const at = attachPoints(graph, [{ id: 'atm', floorId: 'TEST_F0', point: [30, 5], link: { edgeId: 'top', at: [30, 0] } }]);
    const atm = at.nodeIds.get('atm')!;
    const closed = applyClosures(at.graph, [corridor(box(60, -5, 10, 10))]);
    // The piece before the closed part still works, the piece behind it does not.
    expect(findRoute(closed, 'a', atm, { unsafeGeometry: true }).distance).toBeCloseTo(35);
    expect(route(closed).edgeIds).toEqual(['left', 'bottom', 'right']);
  });
  it('knows inside from outside in an area with a notch', () => {
    const notch: Point[] = [[0, 0], [30, 0], [30, 30], [20, 30], [20, 10], [10, 10], [10, 30], [0, 30]];
    expect(insideArea([15, 20], notch)).toBe(false); expect(insideArea([5, 20], notch)).toBe(true);
    expect(lineTouchesArea([[15, 40], [15, 15]], notch)).toBe(false); expect(lineTouchesArea([[-5, 20], [40, 20]], notch)).toBe(true);
  });
});

describe('reopening and caching', () => {
  it('without closures it is the very same graph, so the old route comes back exactly', () => {
    const before = route(graph);
    expect(applyClosures(graph, [])).toBe(graph); expect(applyClosures(graph, undefined)).toBe(graph);
    applyClosures(graph, [corridor(box(45, -5, 10, 10))]);
    expect(route(applyClosures(graph, []))).toEqual(before);
    expect(graph.edges.every(item => item.restriction === 'open')).toBe(true);
  });
  it('gives the same object for the same closures and another one when they change', () => {
    const one = applyClosures(graph, [corridor(box(45, -5, 10, 10))]);
    expect(applyClosures(graph, [corridor(box(45, -5, 10, 10))])).toBe(one);
    expect(applyClosures(graph, [corridor(box(45, 75, 10, 10))])).not.toBe(one);
  });
  it('a closure that touches nothing leaves the graph, and every route kept for it, as they are', () => {
    expect(applyClosures(graph, [corridor(box(40, 20, 20, 20)), { id: 'l', kind: 'lift', transitionId: 'none' }])).toBe(graph);
  });
});
