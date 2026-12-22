// Owns: what a temporary closure does to a route graph (T802): which edges a closed lift, escalator or drawn area shuts, and the graph with those edges
// closed, which findRoute already refuses to use. Pure. The input graph is never changed, and without closures it is returned as it is.
// Does not own: closures themselves (the venue file), joining floors or points to the graph. Call it last, after both: a joined lift is one edge here,
// and an edge cut in two by a point is tested piece by piece.
// Tests: tests/unit/apply-closures.test.ts
import type { NavigationGraph, Point } from '@wayfinding/map-engine';

export type RoutingClosure =
  | { id: string; kind: 'lift' | 'escalator'; /** `transitionId` of its landings. */ transitionId: string }
  | { id: string; kind: 'corridor'; floorId: string; /** Corners of the closed area in floor units. */ area: Point[] };

const side = (a: Point, b: Point, p: Point) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
const within = (a: Point, b: Point, p: Point) => p[0] >= Math.min(a[0], b[0]) && p[0] <= Math.max(a[0], b[0]) && p[1] >= Math.min(a[1], b[1]) && p[1] <= Math.max(a[1], b[1]);
/** Two segments share at least one point; touching counts. */
function meet(a: Point, b: Point, c: Point, d: Point): boolean {
  const s1 = Math.sign(side(c, d, a)), s2 = Math.sign(side(c, d, b)), s3 = Math.sign(side(a, b, c)), s4 = Math.sign(side(a, b, d));
  if (s1 !== s2 && s3 !== s4) return true;
  return (s1 === 0 && within(c, d, a)) || (s2 === 0 && within(c, d, b)) || (s3 === 0 && within(a, b, c)) || (s4 === 0 && within(a, b, d));
}
export function insideArea(point: Point, area: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = area.length - 1; i < area.length; j = i++) {
    const a = area[i], b = area[j];
    if ((a[1] > point[1]) !== (b[1] > point[1]) && point[0] < (b[0] - a[0]) * (point[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
/** The line enters or touches the area. */
export function lineTouchesArea(line: readonly Point[], area: readonly Point[]): boolean {
  if (!line.length || area.length < 3) return false;
  if (insideArea(line[0], area)) return true;
  for (let i = 1; i < line.length; i++) for (let k = 0, j = area.length - 1; k < area.length; j = k++) if (meet(line[i - 1], line[i], area[j], area[k])) return true;
  return false;
}

const NONE: ReadonlyMap<string, string> = new Map();
/** Each edge that a closure shuts, with the id of that closure. */
export function closedEdges(graph: NavigationGraph, closures: readonly RoutingClosure[]): ReadonlyMap<string, string> {
  if (!closures.length) return NONE;
  const nodes = new Map(graph.nodes.map(node => [node.id, node]));
  const closed = new Map<string, string>();
  for (const edge of graph.edges) {
    const from = nodes.get(edge.from), to = nodes.get(edge.to);
    if (!from || !to) continue;
    const vertical = from.floorId !== to.floorId;
    const closure = closures.find(item => item.kind === 'corridor'
      ? !vertical && item.floorId === edge.floorId && lineTouchesArea(edge.geometry, item.area)
      : vertical && (from.transitionId === item.transitionId || to.transitionId === item.transitionId));
    if (closure) closed.set(edge.id, closure.id);
  }
  return closed;
}

const applied = new WeakMap<NavigationGraph, Map<string, NavigationGraph>>();
/** A closure is rare and lasts days; two sets cover the one in use and the one a visitor's running route still follows. */
const MAX_SETS_PER_GRAPH = 2;
/** The same graph with every closed edge marked. Asked again with the same closures it returns the same object, so the caches kept per graph are found. */
export function applyClosures(graph: NavigationGraph, closures: readonly RoutingClosure[] | undefined): NavigationGraph {
  if (!closures?.length) return graph;
  let sets = applied.get(graph);
  if (!sets) { sets = new Map(); applied.set(graph, sets); }
  const key = JSON.stringify(closures.map(item => item.kind === 'corridor' ? [item.floorId, item.area] : [item.kind, item.transitionId]));
  let result = sets.get(key);
  if (!result) {
    const closed = closedEdges(graph, closures);
    result = closed.size ? { ...graph, edges: graph.edges.map(edge => closed.has(edge.id) ? { ...edge, restriction: 'closed' as const } : edge) } : graph;
  }
  sets.delete(key); sets.set(key, result);
  if (sets.size > MAX_SETS_PER_GRAPH) sets.delete(sets.keys().next().value!);
  return result;
}
