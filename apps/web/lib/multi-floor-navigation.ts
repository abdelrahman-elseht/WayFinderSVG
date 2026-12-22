// Owns: joining floor graphs through lifts and escalators (T808, T810, D094): one link per lift or escalator and floor pair, always between its own
// landings, and the graph a route between two floors is computed on once the visitor chose "lift" or "escalator".
// A lift links both ways. An escalator links one way, from its `transitionDirection` and the floors' level order; without a direction it links both ways.
// Does not own: closures (packages/routing/src/apply-closures.ts), points without a block (point-graph.ts), or which graphs a journey needs (journey.ts).
import type { FloorBundle, NavigationEdge, NavigationGraph, NavigationNode } from '@wayfinding/map-engine';

export type VerticalType = 'elevator' | 'escalator';
/** What joining needs of a floor. The route worker has no more than this. */
export interface JoinableFloor { floorData: { floor: Pick<FloorBundle['floorData']['floor'], 'id' | 'level'> }; graph: NavigationGraph }

/** Maps published before each lift had its own landing (T809): floor 02 had one lobby point, which belongs to the shared lift of the other floors. */
const SHARED_LOBBY = 'B03-02-lift-lobby-landing';
const SHARED_LIFT = 'B03-transition-lift-5';

// Floor graphs are immutable per loaded revision (a publication replaces the bundle object),
// so the merged graph is memoised on the identity chain of the floor graphs plus their floor ids and levels.
type MergeNode = { next: WeakMap<object, MergeNode>; floors?: string; merged?: NavigationGraph };
const mergeRoot = new WeakMap<object, MergeNode>();

export function multiFloorNavigation(bundles: readonly JoinableFloor[]): NavigationGraph {
  if (!bundles.length) return buildMultiFloorNavigation(bundles);
  let level = mergeRoot;
  let node!: MergeNode;
  for (const bundle of bundles) {
    const found = level.get(bundle.graph);
    node = found ?? { next: new WeakMap() };
    if (!found) level.set(bundle.graph, node);
    level = node.next;
  }
  const floors = bundles.map(({ floorData: { floor } }) => `${floor.id}:${floor.level}`).join('|');
  if (!node.merged || node.floors !== floors) { node.merged = buildMultiFloorNavigation(bundles); node.floors = floors; }
  return node.merged;
}

/** The link between two landings of one lift or escalator, or null when the two sides do not agree. */
function link(transitionId: string, a: NavigationNode, b: NavigationNode, levels: ReadonlyMap<string, number>): NavigationEdge | null {
  if (a.floorId === b.floorId || a.buildingId !== b.buildingId || a.type !== b.type || a.status !== 'candidate' || b.status !== 'candidate'
    || a.transitionAccessibility !== b.transitionAccessibility || a.transitionRestriction !== b.transitionRestriction) return null;
  // One side without a direction is a floor published before directions: the escalator is used both ways until that floor is published again.
  const direction = a.type === 'escalator' && a.transitionDirection === b.transitionDirection ? a.transitionDirection : undefined;
  const aIsLower = (levels.get(a.floorId) ?? 0) < (levels.get(b.floorId) ?? 0);
  const [from, to] = direction && (direction === 'up') !== aIsLower ? [b, a] : [a, b];
  return {
    id: `vertical-${transitionId}-${from.floorId}-${to.floorId}`,
    from: from.id,
    to: to.id,
    floorId: from.floorId,
    pathType: from.type as VerticalType,
    distance: 0,
    distanceUnit: 'map-unit',
    accessibility: from.transitionAccessibility ?? 'unknown',
    restriction: from.transitionRestriction ?? 'unknown',
    status: 'candidate',
    bidirectional: !direction,
    geometry: [from.point, to.point],
  };
}

function buildMultiFloorNavigation(bundles: readonly JoinableFloor[]): NavigationGraph {
  const nodes = bundles.flatMap(bundle => bundle.graph.nodes);
  const levels = new Map(bundles.map(({ floorData: { floor } }) => [floor.id, floor.level]));
  const landings = new Map<string, NavigationNode[]>();
  for (const node of nodes) {
    const transitionId = node.id === SHARED_LOBBY ? SHARED_LIFT : node.transitionId;
    if (!transitionId || transitionId.endsWith('-unpaired') || (node.type !== 'escalator' && node.type !== 'elevator')) continue;
    landings.set(transitionId, [...(landings.get(transitionId) ?? []), node]);
  }
  const links: NavigationEdge[] = [];
  for (const [transitionId, stops] of landings) {
    // Two landings of one lift on one floor: nobody can say which is meant, so it is not used.
    if (new Set(stops.map(stop => stop.floorId)).size !== stops.length) continue;
    for (let i = 0; i < stops.length; i++) for (let j = i + 1; j < stops.length; j++) {
      const edge = link(transitionId, stops[i], stops[j], levels);
      if (edge) links.push(edge);
    }
  }
  return {
    routingPolicy: 'drawing-based',
    nodes,
    edges: [...bundles.flatMap(bundle => bundle.graph.edges), ...links],
    metersPerUnit: null,
    calibrationStatus: 'unknown',
    navigableAreas: [],
    walls: [],
    status: 'candidate',
    floorConstraints: Object.fromEntries(bundles.map(bundle => [bundle.floorData.floor.id, {
      walls: bundle.graph.walls,
      navigableAreas: bundle.graph.navigableAreas,
    }])),
  };
}

const isVertical = (edge: NavigationEdge): edge is NavigationEdge & { pathType: VerticalType } => edge.pathType === 'elevator' || edge.pathType === 'escalator';
/** Every lift and escalator that carries a visitor from one floor to the other, closed ones included, each turned to run that way. */
export function verticalLinks(graph: NavigationGraph, startFloorId: string, destinationFloorId: string): (NavigationEdge & { pathType: VerticalType })[] {
  const nodes = new Map(graph.nodes.map(node => [node.id, node]));
  return graph.edges.filter(isVertical).flatMap(edge => {
    const from = nodes.get(edge.from)?.floorId, to = nodes.get(edge.to)?.floorId;
    if (from === to) return [];
    if (from === startFloorId && to === destinationFloorId) return [edge.bidirectional ? { ...edge, bidirectional: false } : edge];
    if (edge.bidirectional && from === destinationFloorId && to === startFloorId)
      return [{ ...edge, from: edge.to, to: edge.from, floorId: startFloorId, bidirectional: false, geometry: [...edge.geometry].reverse() }];
    return [];
  });
}

const transitionGraphs = new WeakMap<NavigationGraph, Map<string, NavigationGraph>>();
/**
 * The joined graph with only the links of one type that run from the start's floor to the destination's. They are one-way here, so a route changes floor
 * exactly once and leaves by the lift it entered. Memoised per merged graph, so findRoute's prepared-graph caches are reused across calls.
 */
export function routeGraphForTransition(graph: NavigationGraph, startFloorId: string, destinationFloorId: string, type: VerticalType): NavigationGraph {
  let byTransition = transitionGraphs.get(graph);
  if (!byTransition) { byTransition = new Map(); transitionGraphs.set(graph, byTransition); }
  const key = `${startFloorId}|${destinationFloorId}|${type}`;
  let filtered = byTransition.get(key);
  if (!filtered) {
    const floors = new Map(graph.nodes.map(node => [node.id, node.floorId]));
    filtered = { ...graph, edges: [...graph.edges.filter(edge => floors.get(edge.from) === floors.get(edge.to)), ...verticalLinks(graph, startFloorId, destinationFloorId).filter(edge => edge.pathType === type)] };
    byTransition.set(key, filtered);
  }
  return filtered;
}
