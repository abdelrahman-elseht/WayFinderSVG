// Owns: writing a block's roof logo into the room tags (D130). Shown is the normal state, so it is stored as no entry.
import type { RoomTag } from '../../../../lib/venue';

export function withRoofLogo(tags: Record<string, RoomTag>, roomId: string, patch: { logo?: string | null; shown?: boolean }): Record<string, RoomTag> {
  const { [roomId]: old, ...rest } = tags; const next: RoomTag = { ...old };
  if (patch.logo) next.logo = patch.logo; else if (patch.logo === null) delete next.logo;
  if (patch.shown === false) next.roofLogo = false; else if (patch.shown) delete next.roofLogo;
  return Object.keys(next).length ? { ...rest, [roomId]: next } : rest;
}
