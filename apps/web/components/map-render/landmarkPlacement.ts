// Owns source-to-instance transforms in the floor layer's X/Z frame. Heights are illustrative.
import { Matrix4 } from 'three';
import type { MapFeature, Point } from '@wayfinding/map-engine';
import { BLOCK_HEIGHT } from '../blockFootprint';
import { BLOCK_BASE_Y } from './blockBatchModel';
import type { Pt } from './roofTextLayout';

function transform(center: Point, x: number, z: number, dx: number, dz: number, width: number, depth: number, roof = false) {
  return new Matrix4().set(
    dz*width/100, 0, dx*depth/100, (x-center[0])/100,
    0, BLOCK_HEIGHT, 0, BLOCK_BASE_Y + (roof ? BLOCK_HEIGHT + .009 : 0),
    -dx*width/100, 0, dz*depth/100, (z-center[1])/100,
    0, 0, 0, 1);
}

export function equipmentMatrix(feature: MapFeature, center: Point) {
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
  return transform(center, a*dz+b*dx, b*dz-a*dx, dx,dz,w*.98,d*.98);
}

// Signed squared clearance. A disk inside this radius cannot bridge a wall notch or touch a glyph.
function clearance(x: number, y: number, ring: readonly Pt[]) {
  let inside = false, best = Infinity;
  for (let i=0, j=ring.length-1; i<ring.length; j=i++) {
    const a = ring[j], b = ring[i], dx = b[0]-a[0], dy = b[1]-a[1];
    if ((a[1]>y) !== (b[1]>y) && x < a[0]+dx*(y-a[1])/dy) inside = !inside;
    const t = Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy || 1)));
    const u = x-a[0]-dx*t, v = y-a[1]-dy*t;
    best = Math.min(best,u*u+v*v);
  }
  return inside ? best : -best;
}

export function restroomMatrix(polygon: Point[], center: Point, ink: readonly (readonly Pt[])[]) {
  const xs = polygon.map(p => p[0]), ys = polygon.map(p => p[1]);
  const left = Math.min(...xs), top = Math.min(...ys);
  const w = (Math.max(...xs)-left)/7, h = (Math.max(...ys)-top)/7;
  let x = left, y = top, best = 0;
  function consider(u: number, v: number) {
    let score = clearance(u,v,polygon);
    if (score <= best) return;
    for (const quad of ink) score = Math.min(score,-clearance(u,v,quad));
    if (score > best) { best = score; x = u; y = v; }
  }
  for (let i=1; i<7; i++) for (let j=1; j<7; j++) consider(left+i*w,top+j*h);
  for (const step of [.5,.25,.125]) {
    const u=x, v=y;
    for (let i=-1; i<=1; i++) for (let j=-1; j<=1; j++) consider(u+i*w*step,v+j*h*step);
  }
  const diameter = Math.min(50,1.84*Math.sqrt(best));
  return transform(center,x,y,0,1,diameter,diameter,true);
}
