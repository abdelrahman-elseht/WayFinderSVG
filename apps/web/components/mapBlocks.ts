import { presentationColor, type ColorGroup, type MapFeature, type Point, type Room, type RoomCategory, type EvidenceStatus, type RoomContent } from '@wayfinding/map-engine';

import { BLOCK_HEIGHT, roomBlockFootprint, roomBlockHeight, roomFootprint } from './blockFootprint';

export { BLOCK_HEIGHT, roomFootprint };
export type MapBlock = { id: string; polygon: Point[]; category: RoomCategory; geometryStatus: EvidenceStatus; height: number; color?: string };

export function roomBlock(room: Room, content?: RoomContent, groups: ColorGroup[] = []): MapBlock | null {
  const polygon = roomBlockFootprint(room);
  if (!polygon) return null;
  return { id: room.id, polygon, category: room.category, geometryStatus: room.polygon ? room.geometryStatus : 'candidate',
    height: roomBlockHeight(room), color: presentationColor(content, groups) };
}

export function featureBlock(feature: MapFeature): MapBlock {
  return { id: feature.id, polygon: feature.polygon, category: 'circulation', geometryStatus: feature.geometryStatus, height: BLOCK_HEIGHT };
}
