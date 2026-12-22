// Owns: joining a point that has no block (ATM, exit, desk, QR sticker, screen) to a floor's walking graph, as two pure functions.
//   createPointLinker / findPointLink: work out where the point meets the nearest corridor edge, or that it cannot be reached.
//   attachPoints: apply stored links, giving a graph in which each point is a node.
// Does not own: which points exist or where a link is stored (the venue file), wall and area maths (geometry-safety.ts), routing (index.ts).
// The input graph is never changed. Attach only the points a route starts or ends at: a route between two rooms then reads the very same
// graph object as before points existed, so it cannot change.
import type { NavigationEdge, NavigationGraph, NavigationNode, Point } from '@wayfinding/map-engine';
import { createPolylineValidator } from './geometry-safety';

type Wall = [Point, Point];
/** Where a point joins the graph: the corridor edge, and the place on that edge's line. */
export interface PointLink { edgeId: string; at: Point }
export interface LinkablePoint { id: string; floorId: string; point: Point; link: PointLink }
export interface PointLinkOptions {
  /** Edges that must stay whole because other code finds them by id. */
  protectedEdgeIds?: ReadonlySet<string>;
  /** Other versions of this floor's walls that the link must clear too (visitors receive rounded walls). */
  otherWalls?: readonly (readonly Wall[])[];
  /** Least distance between the link and any wall, in drawing units. Not a physical clearance claim. */
  clearance?: number;
  /** Nodes visitors arrive from (start room, lifts, escalators). Only paths connected to one of them are used: a drawing can hold path pieces that lead nowhere. */
  reachableFrom?: readonly string[];
}

export const LINK_CLEARANCE = 1;
/** A place this close to an edge's end is that end: a sliver of an edge would add a turn nobody can see. */
export const SNAP_TO_NODE = .5;
/** A point this close to the path is on it, and needs no link of its own. */
export const ON_PATH = .5;
/** Two links this close share one node. */
const SAME_PLACE = 1e-3;
/** A stored link this far from its edge means the edge has been redrawn since. */
const STALE_LINK = .01;

const validPoint = (point: Point) => Array.isArray(point) && point.length === 2 && point.every(Number.isFinite);
const gap = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const lineLength = (points: Point[]) => points.slice(1).reduce((sum, point, i) => sum + gap(points[i], point), 0);

function closestOnSegment(point: Point, a: Point, b: Point): { at: Point; t: number } {
  const x = b[0] - a[0], y = b[1] - a[1], square = x * x + y * y;
  const t = square > 0 ? Math.max(0, Math.min(1, ((point[0] - a[0]) * x + (point[1] - a[1]) * y) / square)) : 0;
  return { at: t === 0 ? [a[0], a[1]] : t === 1 ? [b[0], b[1]] : [a[0] + x * t, a[1] + y * t], t };
}
/** Shortest distance between two segments that do not cross (crossing is the validator's to find). */
const segmentGap = (a: Point, b: Point, c: Point, d: Point) => Math.min(
  gap(a, closestOnSegment(a, c, d).at), gap(b, closestOnSegment(b, c, d).at),
  gap(c, closestOnSegment(c, a, b).at), gap(d, closestOnSegment(d, a, b).at));

/** The line cut in two at a place on segment `index`; no repeated point at the cut. */
function cut(points: Point[], index: number, at: Point): [Point[], Point[]] {
  const before = points.slice(0, index + 1), after = points.slice(index + 1);
  return [gap(before[before.length - 1], at) > 0 ? [...before, at] : before, gap(after[0], at) > 0 ? [at, ...after] : after];
}

const usable = (graph: NavigationGraph, status: NavigationNode['status']) => status === 'confirmed'
  || (graph.routingPolicy === 'drawing-based' && status === 'candidate');

/** Every node joined to one of `from` by open edges, whatever their direction. */
function connectedNodes(graph: NavigationGraph, from: readonly string[]): ReadonlySet<string> {
  const neighbours = new Map<string, string[]>(graph.nodes.map(node => [node.id, []]));
  for (const edge of graph.edges) if (edge.restriction !== 'closed') {
    neighbours.get(edge.from)?.push(edge.to);
    neighbours.get(edge.to)?.push(edge.from);
  }
  const reached = new Set(from.filter(id => neighbours.has(id)));
  for (const id of reached) for (const next of neighbours.get(id)!) reached.add(next);
  return reached;
}

/**
 * Prepares one floor for many `(point) => link` questions, such as a drag in the CMS. Asks for the nearest corridor edge that a straight line reaches
 * without touching a wall or leaving the walkable area; null means that the point cannot be reached. Door edges are never used, since cutting one
 * would drop the "on your left / right" ending of that room's route.
 */
export function createPointLinker(graph: NavigationGraph, options: PointLinkOptions = {}): (point: Point) => PointLink | null {
  const clearance = options.clearance ?? LINK_CLEARANCE;
  // Wall boxes sit in one flat array: a point that cannot be reached is compared with every edge and wall, and has to answer within a drag.
  const wallSets = [graph.walls, ...(options.otherWalls ?? [])].map(walls => {
    const boxes = new Float64Array(walls.length * 4);
    walls.forEach(([c, d], i) => boxes.set([Math.min(c[0], d[0]), Math.max(c[0], d[0]), Math.min(c[1], d[1]), Math.max(c[1], d[1])], i * 4));
    return { walls, boxes, safe: createPolylineValidator({ ...graph, walls: walls as Wall[], floorConstraints: undefined }) };
  });
  const safe = (points: Point[]) => wallSets.every(set => set.safe(points));
  const clear = (a: Point, b: Point) => {
    const left = Math.min(a[0], b[0]) - clearance, right = Math.max(a[0], b[0]) + clearance;
    const top = Math.min(a[1], b[1]) - clearance, bottom = Math.max(a[1], b[1]) + clearance;
    for (const { walls, boxes } of wallSets) for (let i = 0; i < walls.length; i++) {
      const box = i * 4;
      if (boxes[box + 1] < left || boxes[box] > right || boxes[box + 3] < top || boxes[box + 2] > bottom) continue;
      if (segmentGap(a, b, walls[i][0], walls[i][1]) < clearance) return false;
    }
    return true;
  };
  const nodes = new Map(graph.nodes.map(node => [node.id, node]));
  const reached = options.reachableFrom && connectedNodes(graph, options.reachableFrom);
  const edges = graph.edges.filter(edge => {
    const from = nodes.get(edge.from), to = nodes.get(edge.to);
    return edge.pathType === 'corridor' && !options.protectedEdgeIds?.has(edge.id) && edge.restriction !== 'closed' && (!reached || reached.has(edge.from))
      && !!from && !!to && from.floorId === to.floorId && usable(graph, edge.status) && usable(graph, from.status) && usable(graph, to.status)
      && edge.geometry.length > 1 && edge.geometry.every(validPoint);
  });
  const edgeSafe = new Map<string, boolean>();
  const safeEdge = (edge: NavigationEdge) => {
    let known = edgeSafe.get(edge.id);
    if (known === undefined) { known = safe(edge.geometry); edgeSafe.set(edge.id, known); }
    return known;
  };

  return point => {
    if (!validPoint(point) || !safe([point, point])) return null;
    const candidates = edges.flatMap(edge => edge.geometry.slice(1).map((end, index) => {
      const { at } = closestOnSegment(point, edge.geometry[index], end);
      return { edge, index, at, distance: gap(point, at) };
    })).sort((a, b) => a.distance - b.distance);
    for (const { edge, index, at: foot } of candidates) {
      const line = edge.geometry, first = line[0], last = line[line.length - 1];
      const at = gap(foot, first) <= SNAP_TO_NODE ? first : gap(foot, last) <= SNAP_TO_NODE ? last : foot;
      if (gap(point, at) > ON_PATH && !(clear(point, at) && safe([point, at]))) continue;
      if (!safeEdge(edge) || (at === foot && !cut(line, index, at).every(safe))) continue;
      return { edgeId: edge.id, at: [at[0], at[1]] };
    }
    return null;
  };
}

/** One point's link; use `createPointLinker` to ask about several points on one floor. */
export const findPointLink = (graph: NavigationGraph, point: Point, options?: PointLinkOptions): PointLink | null => createPointLinker(graph, options)(point);

/**
 * The graph with each point joined to it, and each point's node id. Works on a floor's graph and on graphs joined across floors. A point whose edge
 * is gone or redrawn is left out of `nodeIds`. Nothing is claimed about access: the new parts are `candidate`, and a link's accessibility is `unknown`.
 */
export function attachPoints(graph: NavigationGraph, points: readonly LinkablePoint[]): { graph: NavigationGraph; nodeIds: ReadonlyMap<string, string> } {
  const nodeIds = new Map<string, string>();
  const byEdge = new Map<string, LinkablePoint[]>();
  for (const point of new Map(points.map(item => [item.id, item])).values()) byEdge.set(point.link.edgeId, [...(byEdge.get(point.link.edgeId) ?? []), point]);
  const nodes = new Map(graph.nodes.map(node => [node.id, node]));
  const newNodes: NavigationNode[] = [], pointNodes: NavigationNode[] = [], links: NavigationEdge[] = [];

  const edges = graph.edges.flatMap(edge => {
    const wanted = byEdge.get(edge.id), from = nodes.get(edge.from), to = nodes.get(edge.to);
    if (!wanted || !from || !to || edge.geometry.length < 2) return [edge];
    const total = lineLength(edge.geometry);
    const placed = wanted.flatMap(point => {
      if (point.floorId !== edge.floorId || !validPoint(point.point) || !validPoint(point.link.at)) return [];
      let arc = 0, best = { distance: Infinity, arc: 0 };
      edge.geometry.slice(1).forEach((end, i) => {
        const start = edge.geometry[i], { at, t } = closestOnSegment(point.link.at, start, end), distance = gap(point.link.at, at);
        if (distance < best.distance) best = { distance, arc: arc + t * gap(start, end) };
        arc += gap(start, end);
      });
      return best.distance <= STALE_LINK ? [{ point, arc: best.arc }] : [];
    }).sort((a, b) => a.arc - b.arc || (a.point.id < b.point.id ? -1 : 1));

    const parts: NavigationEdge[] = [];
    let rest = edge.geometry, restFrom = edge.from, restArc = 0;
    for (const { point, arc } of placed) {
      let joint: { id: string; point: Point };
      if (arc <= SAME_PLACE) joint = from;
      else if (arc >= total - SAME_PLACE) joint = to;
      else if (arc - restArc <= SAME_PLACE) joint = newNodes[newNodes.length - 1];
      else {
        let index = 0, walked = restArc;
        while (index < rest.length - 2 && walked + gap(rest[index], rest[index + 1]) < arc) walked += gap(rest[index], rest[index++ + 1]);
        const at: Point = [point.link.at[0], point.link.at[1]];
        const [before, after] = cut(rest, index, at);
        const node: NavigationNode = { id: `venue-joint-${point.id}`, buildingId: from.buildingId, floorId: edge.floorId, point: at, type: 'junction', status: 'candidate' };
        newNodes.push(node);
        parts.push({ ...edge, id: `${edge.id}#${parts.length}`, from: restFrom, to: node.id, geometry: before, distance: edge.distance * lineLength(before) / total });
        rest = after; restFrom = node.id; restArc = arc; joint = node;
      }
      if (gap(point.point, joint.point) <= ON_PATH) { nodeIds.set(point.id, joint.id); continue; }
      const node: NavigationNode = { id: `venue-point-${point.id}`, buildingId: from.buildingId, floorId: edge.floorId, point: [point.point[0], point.point[1]], type: 'junction', status: 'candidate' };
      links.push({ id: `venue-link-${point.id}`, from: joint.id, to: node.id, floorId: edge.floorId, pathType: 'corridor', distance: gap(joint.point, node.point), distanceUnit: 'map-unit',
        accessibility: 'unknown', restriction: 'unknown', status: 'candidate', bidirectional: true, geometry: [joint.point, node.point] });
      nodeIds.set(point.id, node.id);
      pointNodes.push(node);
    }
    return parts.length ? [...parts, { ...edge, id: `${edge.id}#${parts.length}`, from: restFrom, geometry: rest, distance: edge.distance * lineLength(rest) / total }] : [edge];
  });
  if (!nodeIds.size) return { graph, nodeIds };
  return { graph: { ...graph, nodes: [...graph.nodes, ...newNodes, ...pointNodes], edges: [...edges, ...links] }, nodeIds };
}
