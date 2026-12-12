// Owns: which rooms/features become raised map blocks and their footprint polygons (plan coordinates).
// Shared by runtime (mapBlocks.ts) and the build-time raster generator (scripts/integration/map-raster.mjs), which transpiles
// this file directly, so it must stay free of runtime imports (type-only imports are fine).
// Does not own: block colours, geometry status, or rendering (mapBlocks.ts, FloorMap.tsx).
import type { MapFeature, Point, Room } from '@wayfinding/map-engine';

// Display height is illustrative, never a surveyed architectural dimension.
export const BLOCK_HEIGHT = .65;
export const FLAT_BLOCK_HEIGHT = .045;
export const roomFootprint = (room: Room) => room.polygon ?? room.displayFootprint?.polygon ?? null;
export const roomBlockHeight = (room: Room) => room.category === 'circulation' && !/^stairs?\b/i.test(room.name.en) ? FLAT_BLOCK_HEIGHT : BLOCK_HEIGHT;

// Footprints of the raised blocks: the area whose drawing is removed from the display raster.
// Flat circulation blocks (corridors, lobbies) are not raised and keep their drawing.
export function raisedBlockPolygons(rooms: readonly Room[], features: readonly MapFeature[] = []): Point[][] {
  const polygons: Point[][] = [];
  for (const room of rooms) {
    const polygon = roomFootprint(room);
    if (polygon && roomBlockHeight(room) === BLOCK_HEIGHT) polygons.push(polygon);
  }
  for (const feature of features) polygons.push(feature.polygon);
  return polygons;
}
