import { createHash } from 'node:crypto';
import type { FloorBundle, Room } from '@wayfinding/map-engine';

const sourceMapRevision: Record<string, string> = {
  GF: '96108092be9fe309',
  '01': 'e21e531eaa0226e8',
  '02': '98457a99676e68fe',
};

const publicBundles = new WeakMap<FloorBundle, FloorBundle>();

/** Wall points go to visitors at 0.1 drawing units (D058): the source keeps float32 noise such as 633.09009, about two thirds of the floor payload.
 * Every route between two rooms keeps the same status, nodes and smoothed line (tests/unit/public-navigation-bundle.test.ts). Navigable areas keep
 * full precision, because rounding can fold a thin polygon edge and the route validator then rejects the whole floor. */
export const PUBLIC_WALL_DECIMALS = 1;
const wallScale = 10 ** PUBLIC_WALL_DECIMALS;
const roundCoordinate = (value: number) => Math.round(value * wallScale) / wallScale;
function roundedWalls(walls: FloorBundle['graph']['walls']): FloorBundle['graph']['walls'] {
  if (!Array.isArray(walls)) return walls;
  return walls.map(wall => Array.isArray(wall)
    ? wall.map(point => Array.isArray(point) && point.every(Number.isFinite) ? [roundCoordinate(point[0]), roundCoordinate(point[1])] : point)
    : wall) as FloorBundle['graph']['walls'];
}
const publicRevisions = new WeakMap<FloorBundle, string>();

export function publicNavigationBundle(bundle: FloorBundle): FloorBundle {
  const cached = publicBundles.get(bundle);
  if (cached) return cached;
  const { adminAuthoring: _adminAuthoring, ...sourceGraph } = bundle.graph;
  const graph = { ...sourceGraph, walls: roundedWalls(sourceGraph.walls) };
  const revision = bundle.floorData.building.id === 'B03' ? sourceMapRevision[bundle.floorData.floor.id] : undefined;
  const floorData = revision
    ? { ...bundle.floorData, floor: { ...bundle.floorData.floor, mapAsset: `${bundle.floorData.floor.mapAsset}?v=${revision}` } }
    : bundle.floorData;
  const publicBundle = { ...bundle, floorData, graph };
  publicBundles.set(bundle, publicBundle);
  return publicBundle;
}

const mapBundles = new WeakMap<FloorBundle, FloorBundle>();

export function publicMapBundle(bundle: FloorBundle): FloorBundle {
  const cachedMap = mapBundles.get(bundle);
  if (cachedMap) return cachedMap;
  const mapBundle = buildPublicMapBundle(bundle);
  mapBundles.set(bundle, mapBundle);
  return mapBundle;
}

function buildPublicMapBundle(bundle: FloorBundle): FloorBundle {
  const publicBundle = publicNavigationBundle(bundle);
  return {
    ...publicBundle,
    graph: {
      ...publicBundle.graph,
      nodes: publicBundle.graph.nodes.filter(node => node.type === 'elevator' || node.type === 'escalator'),
      edges: [],
      walls: [],
      navigableAreas: [],
      floorConstraints: undefined,
    },
  };
}

export function publicNavigationRevision(bundle: FloorBundle): string {
  const cached = publicRevisions.get(bundle);
  if (cached) return cached;
  const revision = createHash('sha256').update(JSON.stringify(bundle)).digest('hex');
  publicRevisions.set(bundle, revision);
  return revision;
}

export type PublicRoomSummary = Pick<Room, 'id' | 'code' | 'buildingId' | 'floorId' | 'name' | 'category' | 'centroid' | 'doorNodeId' | 'aliases' | 'public' | 'navigationPartial' | 'navigationNote' | 'geometryStatus' | 'contentRef' | 'availability'>;
export type PublicFloorDirectory = {
  floor: FloorBundle['floorData']['floor'];
  rooms: PublicRoomSummary[];
  kiosks: FloorBundle['floorData']['kiosks'];
  navigationDefaults: FloorBundle['floorData']['navigationDefaults'];
  revision: string;
};

const directoryCache = new WeakMap<FloorBundle, PublicFloorDirectory>();

function publicFloorDirectory(publicBundle: FloorBundle): PublicFloorDirectory {
  const cached = directoryCache.get(publicBundle);
  if (cached) return cached;
  const item = publicBundle;
  const directory: PublicFloorDirectory = {
    floor: item.floorData.floor,
    rooms: item.floorData.rooms.map((room): PublicRoomSummary => ({
      id: room.id, code: room.code, buildingId: room.buildingId, floorId: room.floorId,
      name: room.name, category: room.category, centroid: room.centroid, doorNodeId: room.doorNodeId,
      aliases: room.aliases, public: room.public, navigationPartial: room.navigationPartial,
      navigationNote: room.navigationNote, geometryStatus: room.geometryStatus, contentRef: room.contentRef,
      ...(room.availability ? { availability: room.availability } : {}),
    })),
    kiosks: item.floorData.kiosks,
    navigationDefaults: item.floorData.navigationDefaults,
    revision: publicNavigationRevision(item),
  };
  directoryCache.set(publicBundle, directory);
  return directory;
}

/** Per-floor public bundle and directory (with revision hash), computed once per validated bundle. */
export function publicFloorDirectories(floorBundles: FloorBundle[]) {
  const publicFloorBundles = floorBundles.map(publicNavigationBundle);
  return { publicFloorBundles, directories: publicFloorBundles.map(publicFloorDirectory) };
}
