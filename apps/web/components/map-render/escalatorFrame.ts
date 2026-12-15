// Owns: the plan-space frame of an equipment casing (long axis, centre, extents) shared by the 3D instance matrix and the escalator ride.
// Does not own: matrices or three.js (landmarkPlacement.ts), ride timing and geometry (escalatorRide.ts).
import type { MapFeature } from '@wayfinding/map-engine';

export interface EquipmentFrame {
  /** Unit long axis in plan coordinates. For escalators it points to the LOW landing (the model's +Z end, dz >= 0). */
  dx: number; dz: number;
  /** Centre of the casing in plan coordinates. */
  x: number; z: number;
  /** Extent across (w) and along (d) the long axis in plan units. */
  w: number; d: number;
}

export function equipmentFrame(feature: MapFeature): EquipmentFrame {
  const p = feature.polygon;
  // Project the casing onto its longest edge. A source corner can be split into two edges.
  let dx = 0, dz = 0, length = 0;
  for (let i=0; i<p.length; i++) {
    const a = p[i], b = p[(i+1)%p.length];
    const x = b[0]-a[0], z = b[1]-a[1], size = Math.hypot(x,z);
    if (size > length) { length = size; dx = x/size; dz = z/size; }
  }
  // B03 banks (D043): long axis towards the lobby. East pair faces west on GF/01.
  const direction = feature.kind === 'escalator' || feature.floorId === '02' ? dz
    : /-elevator-[45]$/.test(feature.id) ? -dx : dx;
  if (direction < 0) { dx = -dx; dz = -dz; }
  const u = p.map(([x,z]) => x*dz-z*dx), v = p.map(([x,z]) => x*dx+z*dz);
  const w = Math.max(...u)-Math.min(...u), d = Math.max(...v)-Math.min(...v);
  const a = Math.min(...u)+w/2, b = Math.min(...v)+d/2;
  return { dx, dz, x: a*dz+b*dx, z: b*dz-a*dx, w, d };
}
