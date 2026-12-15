// Converts the source outline into decorative glass and metal batches. No routing or access data.
import { BoxGeometry, BufferGeometry, Float32BufferAttribute } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Point } from '@wayfinding/map-engine';

type VoidOutline = { id: string; polygon: readonly (readonly number[])[]; openEdges?: readonly number[] };
export type VoidRailingData = { floorId: string; voids: readonly VoidOutline[] };

const BASE_Y = 0;
const GLASS_TOP = .11;
const RAIL_SIZE = .022;
const POST_SIZE = .016;
const POST_SPACING = 28;

function distance(a: readonly number[], b: readonly number[]) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

export function buildVoidRailingGeometry(data: VoidRailingData, centre: Point) {
  const positions: number[] = [];
  const indices: number[] = [];
  const metalParts: BoxGeometry[] = [];
  const sceneX = (x: number) => (x - centre[0]) / 100;
  const sceneZ = (y: number) => (y - centre[1]) / 100;

  for (const { polygon, openEdges } of data.voids) {
    const edgeCount = polygon.length;
    if (edgeCount < 3) continue;
    const open = new Set(openEdges?.filter(i => Number.isInteger(i) && i >= 0 && i < edgeCount));
    const posts: (readonly number[])[] = [];
    const endPosts = new Set<readonly number[]>();
    for (const [i, a] of polygon.entries()) {
      if (open.has(i)) continue;
      const next = (i + 1) % edgeCount;
      const b = polygon[next];
      const length = distance(a, b);
      if (!length) continue;
      if (open.has((i + edgeCount - 1) % edgeCount)) endPosts.add(a);
      if (open.has(next)) endPosts.add(b);

      const ax = sceneX(a[0]), az = sceneZ(a[1]);
      const bx = sceneX(b[0]), bz = sceneZ(b[1]);
      const start = positions.length / 3;
      positions.push(ax, BASE_Y, az, bx, BASE_Y, bz, bx, GLASS_TOP, bz, ax, GLASS_TOP, az);
      indices.push(start, start + 1, start + 2, start, start + 2, start + 3);

      const rail = new BoxGeometry(length / 100, RAIL_SIZE, RAIL_SIZE);
      rail.rotateY(-Math.atan2(bz - az, bx - ax));
      rail.translate((ax + bx) / 2, GLASS_TOP, (az + bz) / 2);
      metalParts.push(rail);

      posts.push(a, b);
      const spans = Math.max(1, Math.round(length / POST_SPACING));
      for (let step = 1; step < spans; step++) {
        const t = step / spans;
        posts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }

    const placed: (readonly number[])[] = [];
    for (const point of [...endPosts, ...posts]) {
      // Some drawing vertices are closer than a post is wide. Use one post
      // where their footprints would overlap, giving the open ends priority.
      const clearance = endPosts.has(point) ? 0 : POST_SIZE * 100;
      if (placed.some(other => Math.abs(point[0] - other[0]) <= clearance &&
        Math.abs(point[1] - other[1]) <= clearance)) continue;
      placed.push(point);
      const height = GLASS_TOP - BASE_Y;
      const post = new BoxGeometry(POST_SIZE, height, POST_SIZE);
      post.translate(sceneX(point[0]), BASE_Y + height / 2, sceneZ(point[1]));
      metalParts.push(post);
    }
  }

  if (!indices.length) return null;
  const glass = new BufferGeometry();
  glass.setAttribute('position', new Float32BufferAttribute(positions, 3));
  glass.setIndex(indices);
  const metal = mergeGeometries(metalParts)!;
  metalParts.forEach(part => part.dispose());
  return { glass, metal };
}
