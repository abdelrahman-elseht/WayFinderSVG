// Owns: the pure derivation of a floor's scene inputs (blocks, roof-name blocks, centre, default-fit scale) shared by the live Scene
// (../FloorMap.tsx, FloorLayer.tsx) and the warm-up (floorWarmup.ts), so a warmed cache entry is exactly the one the Scene asks for.
// Results are memoised on the identity of the input arrays, so a floor's layer, the warm-up and Follow view all get the same objects
// and nothing downstream (batch, roof model) rebuilds because an equal-content array was created again.
// Does not own: rendering, caching of GPU objects or scheduling.
import type { Language, MapFeature, Point, Room, RoomContent } from '@wayfinding/map-engine';
import { featureBlock, roomBlock, type MapBlock } from '../mapBlocks';
import { roofNameBlocks, roofTextOptionsFor, stickerLabelsFor, type RoofNameBlock } from './labelModel';

export const floorCenter = (viewBox: readonly number[]): Point => [viewBox[0] + viewBox[2] / 2, viewBox[1] + viewBox[3] / 2];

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
