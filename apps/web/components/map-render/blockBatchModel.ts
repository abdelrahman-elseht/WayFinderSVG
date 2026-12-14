// Owns: the pure geometry of a floor's block batch: every block's extrude merged into ONE vertex array (roof caps first, then side walls),
// with the plan-to-scene transform baked in, per-block vertex ranges and a triangle -> block lookup for picking; plus the merged outline segments.
// Does not own: materials, colours, GPU objects or events (BlockBatch.tsx, BlockOutlines.tsx), the per-block extrude cache (blockGeometryCache.ts).
// The layout depends only on block id, polygon, height and the floor centre, so it is cached by that content and shared by every mount of the floor.
import type { Point } from '@wayfinding/map-engine';
import type { MapBlock } from '../mapBlocks';
import { blockGeometryFor } from './blockGeometryCache';

const SCALE = 100;
/** Block base height above the ink plane (matches the old per-block mesh position). */
export const BLOCK_BASE_Y = .02;
const OUTLINE_LIFT = .027;
const MAX_LAYOUTS = 12;

export interface BlockBatchLayout {
  key: string;
  ids: string[];
  indexOf: Map<string, number>;
  /** Vertex ranges per block inside the merged array: caps occupy [0, capVertices), sides [capVertices, vertexCount). */
  capStart: Int32Array; capCount: Int32Array; sideStart: Int32Array; sideCount: Int32Array;
  positions: Float32Array; normals: Float32Array;
  capVertices: number; vertexCount: number;
  /** Triangle index (faceIndex of a raycast hit) -> block index. */
  faceBlock: Uint16Array;
}

const layouts = new Map<string, BlockBatchLayout>();
export const blockBatchStats = { built: 0, reused: 0 };

export const batchKeyFor = (blocks: readonly MapBlock[], center: Point) =>
  `${center[0]},${center[1]}#${blocks.map(block => `${block.id}|${block.height}|${block.polygon.join(';')}`).join('#')}`;

export function blockBatchLayoutFor(blocks: readonly MapBlock[], center: Point): BlockBatchLayout {
  const key = batchKeyFor(blocks, center);
  const hit = layouts.get(key);
  if (hit) { blockBatchStats.reused++; layouts.delete(key); layouts.set(key, hit); return hit; }
  blockBatchStats.built++;
  const layout = build(key, blocks, center);
  layouts.set(key, layout);
  while (layouts.size > MAX_LAYOUTS) layouts.delete(layouts.keys().next().value as string);
  return layout;
}
export const hasBlockBatchLayout = (blocks: readonly MapBlock[], center: Point) => layouts.has(batchKeyFor(blocks, center));

function build(key: string, blocks: readonly MapBlock[], center: Point): BlockBatchLayout {
  const parts = blocks.map(block => {
    // Equipment keeps its source outline and ID, but its volume belongs to Landmarks.
    const geometry = blockGeometryFor(/-(elevator|escalator)-/.test(block.id) ? { ...block, height: .01 } : block, center).extrude;
    const caps = geometry.groups.find(group => group.materialIndex === 0);
    const sides = geometry.groups.find(group => group.materialIndex === 1);
    return { position: geometry.attributes.position.array as ArrayLike<number>, normal: geometry.attributes.normal.array as ArrayLike<number>, capStart: caps?.start ?? 0, capCount: caps?.count ?? 0, sideStart: sides?.start ?? 0, sideCount: sides?.count ?? 0 };
  });
  const capVertices = parts.reduce((sum, part) => sum + part.capCount, 0);
  const vertexCount = capVertices + parts.reduce((sum, part) => sum + part.sideCount, 0);
  const positions = new Float32Array(vertexCount * 3); const normals = new Float32Array(vertexCount * 3);
  const faceBlock = new Uint16Array(vertexCount / 3);
  const capStart = new Int32Array(blocks.length); const capCount = new Int32Array(blocks.length);
  const sideStart = new Int32Array(blocks.length); const sideCount = new Int32Array(blocks.length);
  // The old mesh was rotated -90 degrees about X and lifted by BLOCK_BASE_Y: (x, y, z) -> (x, z + base, -y).
  const copy = (part: typeof parts[number], from: number, count: number, to: number, block: number) => {
    for (let v = 0; v < count; v++) {
      const s = (from + v) * 3; const d = (to + v) * 3;
      positions[d] = part.position[s]; positions[d + 1] = part.position[s + 2] + BLOCK_BASE_Y; positions[d + 2] = -part.position[s + 1];
      normals[d] = part.normal[s]; normals[d + 1] = part.normal[s + 2]; normals[d + 2] = -part.normal[s + 1];
    }
    for (let f = to / 3; f < (to + count) / 3; f++) faceBlock[f] = block;
  };
  let cap = 0; let side = capVertices;
  parts.forEach((part, index) => {
    capStart[index] = cap; capCount[index] = part.capCount; copy(part, part.capStart, part.capCount, cap, index); cap += part.capCount;
    sideStart[index] = side; sideCount[index] = part.sideCount; copy(part, part.sideStart, part.sideCount, side, index); side += part.sideCount;
  });
  return { key, ids: blocks.map(block => block.id), indexOf: new Map(blocks.map((block, index) => [block.id, index])), capStart, capCount, sideStart, sideCount, positions, normals, capVertices, vertexCount, faceBlock };
}

/** Outline segments (start xyz, end xyz) of the given blocks as one flat array, plus the cumulative distance along each closed ring (restarting per block, so dashes start where the old per-block lines did). */
export function outlineSegmentsFor(blocks: readonly MapBlock[], center: Point): { segments: Float32Array; distances: Float32Array } {
  let count = 0;
  for (const block of blocks) count += block.polygon.length;
  const segments = new Float32Array(count * 6); const distances = new Float32Array(count * 2);
  let s = 0; let d = 0;
  for (const block of blocks) {
    const points = block.polygon; let run = 0;
    for (let i = 0; i < points.length; i++) {
      const a = points[i]; const b = points[(i + 1) % points.length];
      const ax = (a[0] - center[0]) / SCALE; const az = (a[1] - center[1]) / SCALE; const bx = (b[0] - center[0]) / SCALE; const bz = (b[1] - center[1]) / SCALE;
      const y = block.height + OUTLINE_LIFT;
      segments[s++] = ax; segments[s++] = y; segments[s++] = az; segments[s++] = bx; segments[s++] = y; segments[s++] = bz;
      distances[d++] = run; run += Math.hypot(bx - ax, y - y, bz - az); distances[d++] = run;
    }
  }
  return { segments, distances };
}
