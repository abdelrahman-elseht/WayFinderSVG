// Owns: the list of floors whose scene inputs were prepared in idle time (floorWarmup.ts), so the Scene can mount them hidden
// (FloorLayer.tsx) and a floor switch only flips visibility.
// Does not own: building the inputs (floorWarmup.ts), mounting (../FloorMap.tsx) or the layer content (FloorLayer.tsx).
import type { Floor, Language, MapFeature, Room, RoomContent } from '@wayfinding/map-engine';

export interface FloorLayerInput {
  floor: Floor; rooms: readonly Room[]; contents?: readonly RoomContent[]; mapFeatures?: readonly MapFeature[]; language: Language;
}
const MAX_FLOORS = 6;
let snapshot: readonly FloorLayerInput[] = [];
const listeners = new Set<() => void>();

/** Records a floor whose geometry, roof layouts and textures are warm. A newer input for the same floor replaces the older one. */
export function publishFloorLayer(input: FloorLayerInput) {
  const same = snapshot.find(item => item.floor.id === input.floor.id);
  if (same && same.floor === input.floor && same.rooms === input.rooms && same.contents === input.contents && same.mapFeatures === input.mapFeatures && same.language === input.language) return;
  snapshot = [...snapshot.filter(item => item.floor.id !== input.floor.id), input].slice(-MAX_FLOORS);
  listeners.forEach(listener => listener());
}
export const subscribeFloorLayers = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const floorLayersSnapshot = () => snapshot;
export const MAX_FLOOR_LAYERS = MAX_FLOORS;
