// Owns: the pure derivation of a floor's scene inputs (blocks, roof-name blocks, centre, default-fit scale) shared by the live Scene
// (../FloorMap.tsx, FloorLayer.tsx) and the warm-up (floorWarmup.ts), so a warmed cache entry is exactly the one the Scene asks for.
// Results are memoised on the identity of the input arrays, so a floor's layer, the warm-up and Follow view all get the same objects
// and nothing downstream (batch, roof model) rebuilds because an equal-content array was created again.
// Does not own: rendering, caching of GPU objects or scheduling.
import type { Language, MapFeature, Point, Room, RoomContent } from '@wayfinding/map-engine';
import { featureBlock, roomBlock, type MapBlock } from '../mapBlocks';
import { CAMERA_OFFSET_XYZ, type FitExtent } from './roofPlan';
import type { Obstacle } from './roofTextLayout';
import { roofNameBlocks, roofTextOptionsFor, stickerLabelsFor, type RoofNameBlock } from './labelModel';

export const floorCenter = (viewBox: readonly number[]): Point => [viewBox[0] + viewBox[2] / 2, viewBox[1] + viewBox[3] / 2];

/** Share of the canvas the building fills at the default view (D041); the rest is margin for the pop-up, scrubber and legend. */
export const FIT_FILL = .92;
const fitMemo = new WeakMap<readonly MapBlock[], { key: string; fit: BuildingFit }>();
export interface BuildingFit extends FitExtent {
  /** Camera target on the ground (world units from the floor centre) that centres the building on screen. */
  x: number; z: number;
}
/**
 * The default view: the screen-space box of every block's roof and base under the fixed camera, with FIT_FILL margin, and the ground point
 * that centres it. Pure; the Scene, the idle warm-up and the roof layout planner all ask for the same numbers.
 */
export function buildingFit(blocks: readonly MapBlock[], center: Point, scale = 100, azimuth?: number): BuildingFit | null {
  const key = `${center[0]},${center[1]}`;
  const turned = azimuth !== undefined; // a turned map (D173): the same tilt and distance from another side; not memoised
  const hit = turned ? undefined : fitMemo.get(blocks); if (hit && hit.key === key) return hit.fit;
  const [dx, oy, dz] = CAMERA_OFFSET_XYZ; const radius = Math.hypot(dx, dz);
  const ox = turned ? radius * Math.sin(azimuth) : dx; const oz = turned ? radius * Math.cos(azimuth) : dz; const length = Math.hypot(ox, oy, oz);
  const rl = Math.hypot(oz, ox); const r = [oz / rl, 0, -ox / rl]; const f = [-ox / length, -oy / length, -oz / length];
  const up = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  let minX = Infinity; let maxX = -Infinity; let minV = Infinity; let maxV = -Infinity;
  for (const block of blocks) for (const [px, py] of block.polygon) {
    const x = (px - center[0]) / scale; const z = (py - center[1]) / scale;
    const sx = x * r[0] + z * r[2];
    for (const y of [0, block.height]) { const sv = x * up[0] + y * up[1] + z * up[2]; minX = Math.min(minX, sx); maxX = Math.max(maxX, sx); minV = Math.min(minV, sv); maxV = Math.max(maxV, sv); }
  }
  if (!Number.isFinite(minX)) return null;
  const cx = (minX + maxX) / 2; const cv = (minV + maxV) / 2; const uu = up[0] * up[0] + up[2] * up[2];
  const fit: BuildingFit = { x: cx * r[0] + cv * up[0] / uu, z: cx * r[2] + cv * up[2] / uu, width: (maxX - minX) / FIT_FILL, height: (maxV - minV) / FIT_FILL };
  if (!turned) fitMemo.set(blocks, { key, fit });
  return fit;
}

/** Every block's roof as an obstacle for roof text (D041): text never covers another block's roof. Memoised on the array identity. */
const obstacleMemo = new WeakMap<readonly MapBlock[], Obstacle[]>();
export const obstaclesFor = (blocks: readonly MapBlock[]): Obstacle[] => {
  let list = obstacleMemo.get(blocks);
  if (!list) { list = blocks.filter(block => block.polygon.length >= 3).map(block => ({ id: block.id, polygon: block.polygon as Obstacle['polygon'], top: block.height + .02 })); obstacleMemo.set(blocks, list); }
  return list;
};

const roomBlockMemo = new WeakMap<readonly Room[], { contents: readonly RoomContent[] | undefined; blocks: MapBlock[] }>();
export const roomBlocksFor = (rooms: readonly Room[], contents: readonly RoomContent[] | undefined): MapBlock[] => {
  const memo = roomBlockMemo.get(rooms);
  if (memo && memo.contents === contents) return memo.blocks;
  const byId = new Map((contents ?? []).map(item => [item.id, item]));
  const blocks = rooms.map(room => roomBlock(room, byId.get(room.contentRef))).filter((block): block is MapBlock => block !== null);
  roomBlockMemo.set(rooms, { contents, blocks });
  return blocks;
};

const NO_FEATURES: readonly MapFeature[] = [];
const equipmentMemo = new WeakMap<readonly MapFeature[], MapBlock[]>();
export const equipmentBlocksFor = (features: readonly MapFeature[] | undefined): MapBlock[] => {
  const key = features ?? NO_FEATURES;
  let blocks = equipmentMemo.get(key);
  if (!blocks) { blocks = key.map(featureBlock); equipmentMemo.set(key, blocks); }
  return blocks;
};
export const roofBlocksFor = (blocks: readonly MapBlock[], rooms: readonly Room[], contents: readonly RoomContent[] | undefined, language: Language): RoofNameBlock[] =>
  roofNameBlocks(blocks, rooms, stickerLabelsFor(contents as RoomContent[] | undefined), language, roofTextOptionsFor(contents as RoomContent[] | undefined));
