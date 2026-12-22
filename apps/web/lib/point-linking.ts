// Owns: how a point is linked in this building: the strict check on both wall sets, the edges that must stay whole, and the paths visitors can arrive
// on. The CMS asks it while a point is dragged and the server asks it again when publishing, so a spot shown as linked is a spot that publishes.
// Does not own: the maths (packages/routing/src/attach-point.ts), storing the result (the venue file) or routing with it (point-graph.ts).
import type { FloorBundle, Point } from '@wayfinding/map-engine';
import { createPointLinker, type PointLink } from '../../../packages/routing/src/attach-point';
import { protectedLinkEdgeIds } from './multi-floor-navigation';
import { roundedWalls } from './public-walls';

export type LinkingFloor = { floorData: Pick<FloorBundle['floorData'], 'rooms' | 'navigationDefaults'>; graph: FloorBundle['graph'] };
const linkers = new WeakMap<FloorBundle['graph'], (point: Point) => PointLink | null>();

/** The linker of one floor, prepared once per published graph. `null` from it means that the point cannot be reached. */
export function pointLinkerFor({ floorData, graph }: LinkingFloor): (point: Point) => PointLink | null {
  const known = linkers.get(graph);
  if (known) return known;
  // Visitors reach a floor by lift or escalator, or start at its default room.
  const arrivals = graph.nodes.filter(node => node.type === 'elevator' || node.type === 'escalator').map(node => node.id);
  const startDoor = floorData.rooms.find(room => room.id === floorData.navigationDefaults?.startRoomId)?.doorNodeId;
  const linker = createPointLinker(graph, {
    otherWalls: [roundedWalls(graph.walls)], protectedEdgeIds: protectedLinkEdgeIds, reachableFrom: startDoor ? [...arrivals, startDoor] : arrivals,
  });
  linkers.set(graph, linker);
  return linker;
}
