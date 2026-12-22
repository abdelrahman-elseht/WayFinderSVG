// Owns: the graph a route is computed on when it starts or ends at a point without a block (ATM, exit, desk, QR sticker, screen), and the node ids of
// its two ends. The page (WayfindingApp.tsx, route-prep.ts) and the route worker call the same function with the same points, so both compute the same
// route. Results are kept per graph object, so asking again returns the same graph and findRoute's own caches are found again.
// Does not own: the link and cut maths (packages/routing/src/attach-point.ts), which points are published, joining floors (multi-floor-navigation.ts).
// Only the points of this one route are attached. A route between two rooms gets the graph it was given, untouched (tests/unit/point-graph.test.ts).
import type { NavigationGraph } from '@wayfinding/map-engine';
import { attachPoints, type LinkablePoint } from '../../../packages/routing/src/attach-point';

/** The ends of a route: each is a node (a room's door), or a point, which wins when both are given. */
export interface RouteEnds { startNode: string | null; destinationNode: string | null; startPoint?: LinkablePoint; destinationPoint?: LinkablePoint }
export interface RouteEndsOnGraph { graph: NavigationGraph; startNode: string | null; destinationNode: string | null }

type Attached = ReturnType<typeof attachPoints>;
const attachedByGraph = new WeakMap<NavigationGraph, Map<string, Attached>>();
/** A visitor compares a few places; older pairs are dropped so a long day on one screen does not pile up graphs. */
const MAX_PAIRS_PER_GRAPH = 12;

function attachedTo(graph: NavigationGraph, points: LinkablePoint[]): Attached {
  let byKey = attachedByGraph.get(graph);
  if (!byKey) { byKey = new Map(); attachedByGraph.set(graph, byKey); }
  const key = JSON.stringify(points.map(({ id, floorId, point, link }) => [id, floorId, point, link.edgeId, link.at]));
  const found = byKey.get(key) ?? attachPoints(graph, points);
  byKey.delete(key); byKey.set(key, found);
  if (byKey.size > MAX_PAIRS_PER_GRAPH) byKey.delete(byKey.keys().next().value!);
  return found;
}

/** The graph and end nodes of one route. An end whose point no longer fits this graph has a null node, which routes as "unavailable". */
export function routeEnds(graph: NavigationGraph, ends: RouteEnds): RouteEndsOnGraph {
  const { startNode, destinationNode, startPoint, destinationPoint } = ends;
  const points = [startPoint, destinationPoint].filter(point => point !== undefined);
  if (!points.length) return { graph, startNode, destinationNode };
  const attached = attachedTo(graph, points);
  const nodeOf = (point: LinkablePoint | undefined, node: string | null) => point ? attached.nodeIds.get(point.id) ?? null : node;
  return { graph: attached.graph, startNode: nodeOf(startPoint, startNode), destinationNode: nodeOf(destinationPoint, destinationNode) };
}
