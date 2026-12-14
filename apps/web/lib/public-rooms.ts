// Owns: the public rooms of one building on a floor, as one memoised array per input, so the kiosk map and the idle floor warm-up
// hand the scene the very same array (downstream caches key on its identity).
// Does not own: room data (@wayfinding/map-engine) or scene building (components/map-render/sceneModel.ts).
import type { Room } from '@wayfinding/map-engine';

const publicRooms = new WeakMap<readonly Room[], Map<string, Room[]>>();
export function publicRoomsFor(rooms: readonly Room[], buildingId: string): Room[] {
  let byBuilding = publicRooms.get(rooms);
  if (!byBuilding) { byBuilding = new Map(); publicRooms.set(rooms, byBuilding); }
  let result = byBuilding.get(buildingId);
  if (!result) { result = rooms.filter(room => room.public && room.buildingId === buildingId); byBuilding.set(buildingId, result); }
  return result;
}
