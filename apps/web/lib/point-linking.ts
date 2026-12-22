// Owns: how a point is linked in this building: the strict check on both wall sets, the edges that must stay whole, and the paths visitors can arrive
// on. The CMS asks while a point is dragged and the server asks again when publishing.
// Does not own: the maths (packages/routing/src/attach-point.ts), storing the result (the venue file) or routing with it (point-graph.ts).
import type { FloorBundle, Point } from '@wayfinding/map-engine';
import { createPointLinker, LINK_CLEARANCE, type PointLink, type PointLinkOptions } from '../../../packages/routing/src/attach-point';
import { protectedLinkEdgeIds } from './multi-floor-navigation';
import { roundedWalls } from './public-walls';

export type LinkingFloor = { floorData: Pick<FloorBundle['floorData'], 'rooms' | 'navigationDefaults'>; graph: FloorBundle['graph'] };
type Linker = (point: Point) => PointLink | null;
const strict = new WeakMap<FloorBundle['graph'], Linker>();
const live = new WeakMap<FloorBundle['graph'], Linker>();

function build(cache: WeakMap<FloorBundle['graph'], Linker>, { floorData, graph }: LinkingFloor, options: PointLinkOptions): Linker {
  const known = cache.get(graph);
  if (known) return known;
  // Visitors reach a floor by lift or escalator, or start at its default room.
  const arrivals = graph.nodes.filter(node => node.type === 'elevator' || node.type === 'escalator').map(node => node.id);
  const startDoor = floorData.rooms.find(room => room.id === floorData.navigationDefaults?.startRoomId)?.doorNodeId;
  const linker = createPointLinker(graph, { ...options, protectedEdgeIds: protectedLinkEdgeIds, reachableFrom: startDoor ? [...arrivals, startDoor] : arrivals });
  cache.set(graph, linker);
  return linker;
}

/** For publishing: the floor's full walls and the rounded ones. `null` from it means that the point cannot be reached. */
export const pointLinkerFor = (floor: LinkingFloor): Linker => build(strict, floor, { otherWalls: [roundedWalls(floor.graph.walls)] });

/** Rounding moves a wall by at most this much. */
const ROUNDING = .1;
/** For the CMS while a point is placed or dragged. The browser only has the rounded walls, so it asks for that much more room: what it accepts, publishing accepts. */
export const livePointLinkerFor = (floor: LinkingFloor): Linker => build(live, floor, { clearance: LINK_CLEARANCE + ROUNDING });
