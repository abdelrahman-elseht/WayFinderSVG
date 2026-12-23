import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { validateFloorBundle, type FloorBundle } from '@wayfinding/map-engine';

export type NavigationFloorId = 'GF' | '01' | '02';

type SnapshotCacheEntry = { stamp: string; snapshot: {
  schemaVersion: number; buildingId: string; floorId: NavigationFloorId; revision: string;
  graph: unknown; floorData?: unknown;
} };
const snapshotCache = new Map<string, SnapshotCacheEntry>();
const validatedBundles = new Map<NavigationFloorId | `preview:${NavigationFloorId}`, {
  sourceFloor: unknown;
  graph: unknown;
  contentKey: string;
  bundle: FloorBundle;
}>();

export function navigationStorePath(floorId: NavigationFloorId): string {
  const configured = process.env.WAYFINDING_NAVIGATION_STORE;
  if (configured) {
    const target = path.resolve(configured);
    return floorId === 'GF' ? target : `${target}.${floorId}`;
  }
  const target = path.join(process.cwd(), '.data', 'navigation', 'B03-GF.json');
  return floorId === 'GF' ? target : `${target}.${floorId}`;
}

/** Reconcile deleted endpoints in memory without rewriting source room evidence. */
export function navigationFloorData(floorData: FloorBundle['floorData'], graph: FloorBundle['graph']) {
  const nodes = new Set(graph.nodes.map(node => node.id));
  const roomNodes = new Map(graph.nodes.filter(node => node.roomId).map(node => [node.roomId, node.id]));
  const rooms = floorData.rooms.map(room => room.doorNodeId && !nodes.has(room.doorNodeId)
    ? { ...room, doorNodeId: roomNodes.get(room.id) ?? null } : room);
  const defaults = floorData.navigationDefaults;
  return {
    ...floorData,
    rooms,
    kiosks: floorData.kiosks.map(kiosk => kiosk.nodeId && !nodes.has(kiosk.nodeId)
      ? { ...kiosk, nodeId: null, status: 'unknown' as const } : kiosk),
    navigationDefaults: defaults && rooms.some(room => room.id === defaults.startRoomId && room.doorNodeId)
      ? defaults : undefined,
  };
}

async function readPublishedSnapshot(floorId: NavigationFloorId) {
  const target = navigationStorePath(floorId);
  let metadata;
  try {
    metadata = await stat(target, { bigint: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
  const stamp = `${metadata.mtimeNs}:${metadata.size}`;
  const cached = snapshotCache.get(target);
  if (cached?.stamp === stamp) return cached.snapshot;
  const snapshot = JSON.parse(await readFile(target, 'utf8')) as SnapshotCacheEntry['snapshot'];
  snapshotCache.set(target, { stamp, snapshot });
  return snapshot;
}

type RoomLike = { id: string; polygon: unknown; displayFootprint?: { polygon: unknown }; doorOpening?: unknown; name?: unknown; aliases?: unknown; category?: unknown; navigationNote?: unknown };
const SEMANTIC_FIELDS = ['name', 'aliases', 'category', 'navigationNote'] as const;
const footprintKey = (room: RoomLike) => JSON.stringify(room.polygon ?? room.displayFootprint?.polygon ?? null);
const mergedOpenings = new WeakMap<object, { canonical: unknown; merged: unknown }>();

/**
 * Published snapshots predate Room.doorOpening. Copy it from the canonical floor data by room id, only where the snapshot
 * room has none and the same footprint, so the source opening still lies on the block's own edge. Snapshots are not rewritten.
 * Room names, aliases, category and navigation note are source semantics, not navigation authoring (D056): they always come
 * from the canonical floor data, so a name or category correction shows without republishing the floor.
 * Memoised on snapshot identity so the validated-bundle cache below keeps hitting.
 */
function withCanonicalRoomFields(published: unknown, canonical: unknown): unknown {
  const cached = mergedOpenings.get(published as object);
  if (cached && cached.canonical === canonical) return cached.merged;
  const source = new Map((canonical as { rooms: RoomLike[] }).rooms.map(room => [room.id, room]));
  let changed = false;
  const rooms = (published as { rooms: RoomLike[] }).rooms.map(room => {
    const original = source.get(room.id);
    if (!original) return room;
    let next = room;
    for (const field of SEMANTIC_FIELDS) {
      if (original[field] === undefined || JSON.stringify(original[field]) === JSON.stringify(room[field])) continue;
      next = { ...next, [field]: original[field] };
    }
    if (original.doorOpening && room.doorOpening === undefined && footprintKey(room) === footprintKey(original)) next = { ...next, doorOpening: original.doorOpening };
    if (next !== room) changed = true;
    return next;
  });
  const merged = changed ? { ...(published as object), rooms } : published;
  mergedOpenings.set(published as object, { canonical, merged });
  return merged;
}

/** Re-read metadata on every request so atomic publication renames invalidate the parsed snapshot cache. */
export async function publishedNavigation(
  floorId: NavigationFloorId,
  floorData: unknown,
  canonicalGraph: unknown,
  contents: unknown,
  /** The CMS preview (D169): a graph that is not saved yet, in place of the published one. Kept in its own cache slot, so the published one is never touched. */
  preview?: { graph?: unknown; floorData?: unknown },
): Promise<FloorBundle> {
  let resolvedFloor = floorData;
  let graph = canonicalGraph;
  const snapshot = await readPublishedSnapshot(floorId);
  if (snapshot) {
    if (snapshot.schemaVersion !== 1 || snapshot.buildingId !== 'B03' || snapshot.floorId !== floorId
      || typeof snapshot.revision !== 'string' || !snapshot.graph) {
      throw new Error(`Invalid navigation publication for B03/${floorId}`);
    }
    graph = snapshot.graph;
    if (snapshot.floorData !== undefined) {
      const publishedFloor = snapshot.floorData as { floor?: { id?: unknown }; building?: { id?: unknown } } | null;
      if (!publishedFloor || publishedFloor.floor?.id !== floorId
        || publishedFloor.building?.id !== 'B03') {
        throw new Error(`Invalid published floor data for B03/${floorId}`);
      }
      resolvedFloor = withCanonicalRoomFields(snapshot.floorData, floorData);
    }
  }
  if (preview?.graph !== undefined) graph = preview.graph;
  if (preview?.floorData !== undefined) resolvedFloor = withCanonicalRoomFields(preview.floorData, floorData);
  // A publication replaces the parsed snapshot. CMS content is returned as a fresh copy,
  // so compare its serialized value before reusing the last validated revision.
  const contentKey = JSON.stringify(contents);
  const slot = preview ? `preview:${floorId}` as const : floorId;
  const cached = validatedBundles.get(slot);
  if (cached && cached.sourceFloor === resolvedFloor && cached.graph === graph && cached.contentKey === contentKey) return cached.bundle;
  const bundle = validateFloorBundle(
    navigationFloorData(resolvedFloor as FloorBundle['floorData'], graph as FloorBundle['graph']),
    graph, contents, { allowUnsafeGeometry: floorId !== '02' },
  );
  validatedBundles.set(slot, { sourceFloor: resolvedFloor, graph, contentKey, bundle });
  return bundle;
}
