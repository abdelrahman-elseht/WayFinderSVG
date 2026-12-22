import type { FloorBundle, NavigationEdge, NavigationGraph, NavigationNode } from '@wayfinding/map-engine';

const b03LiftLobby = 'B03-02-lift-lobby-landing';
const b03LiftPairs = [
  { id: 'B03-transition-lift-bank-GF-02', floor: 'GF', landing: 'B03-GF-admin-node-lift-transition' },
  { id: 'B03-transition-lift-bank-01-02', floor: '01', landing: 'B03-01-admin-node-lift-transition' },
] as const;
// This incident edge loses walkable coverage when the experimental Floor 01 strips are removed.
const unverifiedLiftConnector = 'B03-01-admin-458e17948d95452dbe49cd785987fbf7';
/** Edges that are looked up by id, so a point must never cut them in two (lib/point-linking.ts). */
export const protectedLinkEdgeIds: ReadonlySet<string> = new Set([unverifiedLiftConnector]);

export function reviewedLiftPair(start: string, destination: string): string | undefined {
  const otherFloor = start === '02' ? destination : destination === '02' ? start : undefined;
  return b03LiftPairs.find(pair => pair.floor === otherFloor)?.id;
}

// Floor graphs are immutable per loaded revision (a publication replaces the bundle object),
// so the merged graph is memoised on the identity chain of the floor graphs plus their floor ids.
type MergeNode = { next: WeakMap<object, MergeNode>; ids?: string; merged?: NavigationGraph };
const mergeRoot = new WeakMap<object, MergeNode>();

export function multiFloorNavigation(bundles: FloorBundle[]): NavigationGraph {
  if (!bundles.length) return buildMultiFloorNavigation(bundles);
  let level = mergeRoot;
  let node!: MergeNode;
  for (const bundle of bundles) {
    const found = level.get(bundle.graph);
    node = found ?? { next: new WeakMap() };
    if (!found) level.set(bundle.graph, node);
    level = node.next;
  }
  const ids = bundles.map(bundle => bundle.floorData.floor.id).join('|');
  if (!node.merged || node.ids !== ids) { node.merged = buildMultiFloorNavigation(bundles); node.ids = ids; }
  return node.merged;
}

function buildMultiFloorNavigation(bundles: FloorBundle[]): NavigationGraph {
  const nodes = bundles.flatMap(bundle => bundle.graph.nodes);
  const edges = bundles.flatMap(bundle => bundle.graph.edges);
  const transitionNodes = new Map<string, NavigationNode[]>();
  for (const node of nodes) {
    if (!node.transitionId || node.id === b03LiftLobby || node.transitionId.endsWith('-unpaired')
      || (node.type !== 'escalator' && node.type !== 'elevator')) continue;
    transitionNodes.set(node.transitionId, [...(transitionNodes.get(node.transitionId) ?? []), node]);
  }

  // The reviewed bank serves three floors through one editable landing on each.
  // Register each direct ride as its own two-endpoint pair.
  const lobby = nodes.find(node => node.id === b03LiftLobby && node.buildingId === 'B03' &&
    node.floorId === '02' && node.type === 'elevator');
  if (lobby) {
    for (const { id, floor, landing } of b03LiftPairs) {
      const endpoint = transitionNodes.get('B03-transition-lift-5')?.find(node =>
        node.id === landing && node.buildingId === 'B03' && node.floorId === floor && node.type === 'elevator');
      if (endpoint) transitionNodes.set(id, [...(transitionNodes.get(id) ?? []), endpoint, lobby]);
    }
  }

  const transitions: NavigationEdge[] = [];
  for (const [transitionId, endpoints] of transitionNodes) {
    if (endpoints.length !== 2) continue;
    const [from, to] = endpoints;
    const sharedBank = b03LiftPairs.some(pair => pair.id === transitionId) && to.id === b03LiftLobby;
    if (from.floorId === to.floorId || from.buildingId !== to.buildingId || from.type !== to.type
      || from.status !== 'candidate' || to.status !== 'candidate'
      || ((from.floorId === '02' || to.floorId === '02') && from.type !== 'elevator')
      || (!sharedBank && from.transitionName !== to.transitionName)
      || from.transitionAccessibility !== to.transitionAccessibility
      || from.transitionRestriction !== to.transitionRestriction) continue;
    transitions.push({
      id: `vertical-${transitionId}`,
      from: from.id,
      to: to.id,
      floorId: from.floorId,
      pathType: from.type === 'escalator' ? 'escalator' : 'elevator',
      distance: 0,
      distanceUnit: 'map-unit',
      accessibility: from.transitionAccessibility ?? 'unknown',
      restriction: from.transitionRestriction ?? 'unknown',
      status: 'candidate',
      bidirectional: true,
      geometry: [from.point, to.point],
    });
  }

  return {
    routingPolicy: 'drawing-based',
    nodes,
    edges: [...edges, ...transitions],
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

const transitionGraphs = new WeakMap<NavigationGraph, Map<string, NavigationGraph>>();

/** Memoised per merged graph, so findRoute's prepared-graph caches are reused across calls. */
export function routeGraphForTransition(graph: NavigationGraph, transitionId: string): NavigationGraph {
  let byTransition = transitionGraphs.get(graph);
  if (!byTransition) { byTransition = new Map(); transitionGraphs.set(graph, byTransition); }
  let filtered = byTransition.get(transitionId);
  if (!filtered) { filtered = buildTransitionGraph(graph, transitionId); byTransition.set(transitionId, filtered); }
  return filtered;
}

function buildTransitionGraph(graph: NavigationGraph, transitionId: string): NavigationGraph {
  const nodes = new Map(graph.nodes.map(node => [node.id, node]));
  const sharedBank = b03LiftPairs.some(pair => pair.id === transitionId);
  return {
    ...graph,
    edges: graph.edges.filter(edge => {
      if (sharedBank && edge.id === unverifiedLiftConnector) return false;
      if (edge.pathType !== 'elevator' && edge.pathType !== 'escalator') return true;
      const from = nodes.get(edge.from);
      const to = nodes.get(edge.to);
      if (!from || !to || from.floorId === to.floorId) return true;
      return edge.id === `vertical-${transitionId}`;
    }),
  };
}
