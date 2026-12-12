// Owns: content-keyed, ref-counted cache of block extrude + outline geometry so floor switches and re-mounts reuse built geometry.
// Does not own: materials, meshes or block data (../mapBlocks.ts, ../FloorMap.tsx BlockShape).
// Keys include the polygon, so a data revision that changes a block simply builds a new entry; unreferenced entries
// beyond the cap are disposed oldest first.
import * as THREE from 'three';
import { LineGeometry } from 'three-stdlib';
import type { Point } from '@wayfinding/map-engine';
import type { MapBlock } from '../mapBlocks';

const SCALE = 100;
const MAX_ENTRIES = 1000;

export interface BlockGeometry { key: string; extrude: THREE.ExtrudeGeometry; outline: LineGeometry; refs: number }
const cache = new Map<string, BlockGeometry>();
export const blockGeometryStats = { built: 0, reused: 0 };
export const blockGeometryCacheSize = () => cache.size;
export const BLOCK_GEOMETRY_MAX_ENTRIES = MAX_ENTRIES;
// Dev/test only: lets browser checks read cache hits without shipping any UI.
if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') (window as unknown as { __blockGeometryStats?: unknown }).__blockGeometryStats = blockGeometryStats;

function build(key: string, block: MapBlock, center: Point): BlockGeometry {
  const shape = new THREE.Shape();
  block.polygon.forEach(([x, y], index) => index ? shape.lineTo((x - center[0]) / SCALE, -(y - center[1]) / SCALE) : shape.moveTo((x - center[0]) / SCALE, -(y - center[1]) / SCALE));
  shape.closePath();
  const extrude = new THREE.ExtrudeGeometry(shape, { depth: block.height, bevelEnabled: false });
  const ring = block.polygon.concat([block.polygon[0]]);
  const positions = new Float32Array(ring.length * 3);
  ring.forEach(([x, y], index) => { positions[index * 3] = (x - center[0]) / SCALE; positions[index * 3 + 1] = block.height + .027; positions[index * 3 + 2] = (y - center[1]) / SCALE; });
  const outline = new LineGeometry();
  outline.setPositions(positions);
  return { key, extrude, outline, refs: 0 };
}

export function blockGeometryFor(block: MapBlock, center: Point): BlockGeometry {
  const key = `${block.id}|${block.height}|${center[0]},${center[1]}|${block.polygon.join(';')}`;
  const hit = cache.get(key);
  if (hit) { blockGeometryStats.reused++; return hit; }
  blockGeometryStats.built++;
  const entry = build(key, block, center);
  cache.set(key, entry);
  return entry;
}

/** Call from an effect: pairs retain/release so StrictMode's mount-unmount-mount stays balanced. */
export function retainBlockGeometry(entry: BlockGeometry): () => void {
  entry.refs++;
  if (cache.size > MAX_ENTRIES) {
    for (const [key, item] of cache) {
      if (cache.size <= MAX_ENTRIES) break;
      if (item.refs === 0) { item.extrude.dispose(); item.outline.dispose(); cache.delete(key); }
    }
  }
  return () => { entry.refs--; };
}
