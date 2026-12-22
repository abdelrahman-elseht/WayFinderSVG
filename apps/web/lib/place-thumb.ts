// Owns: what a place's thumbnail shows, as pure functions: the cover picture of its media (a video by its poster) and the piece of the floor drawing
// around its room (view box, the room and its neighbours, or a dot for a place without an outline).
// Does not own: the thumbnail's markup and its order with the logo (components/search/PlaceThumb.tsx) or any geometry (the floor data).
import type { MediaItem, Point, Room } from '@wayfinding/map-engine';
import { mediaList } from '@wayfinding/map-engine';

export function coverPicture(content: { media?: readonly MediaItem[]; image: string | null } | null | undefined): string | null {
  if (!content) return null;
  for (const item of mediaList(content.media, content.image)) {
    const picture = item.kind === 'image' ? item.url : item.poster;
    if (picture) return picture;
  }
  return null;
}

/** The thumbnail's shape, width to height. */
export const THUMB_RATIO = 84 / 68;
/** The smallest width of floor shown, in drawing units, so a small room keeps its surroundings. */
const MIN_WIDTH = 420;
/** How much wider than the room the piece is. */
const AROUND = 1.6;

export interface MapCrop { box: { x: number; y: number; width: number; height: number }; shapes: { id: string; points: string; self: boolean }[]; dot: Point | null }

const bounds = (polygon: readonly Point[]) => {
  const xs = polygon.map(point => point[0]); const ys = polygon.map(point => point[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
};

export function mapCrop(room: Pick<Room, 'id'> & { polygon?: Point[] | null; centroid: Point }, floorRooms: readonly Room[]): MapCrop {
  const own = room.polygon?.length ? bounds(room.polygon) : null;
  const cx = own ? (own.x0 + own.x1) / 2 : room.centroid[0]; const cy = own ? (own.y0 + own.y1) / 2 : room.centroid[1];
  const width = Math.max(MIN_WIDTH, own ? Math.max(own.x1 - own.x0, (own.y1 - own.y0) * THUMB_RATIO) * AROUND : 0); const height = width / THUMB_RATIO;
  const box = { x: cx - width / 2, y: cy - height / 2, width, height };
  const shapes = floorRooms.filter(other => {
    if (!other.polygon?.length) return false;
    if (other.id === room.id) return true;
    if (other.category === 'circulation') return false;
    const edge = bounds(other.polygon);
    return edge.x1 > box.x && edge.x0 < box.x + width && edge.y1 > box.y && edge.y0 < box.y + height;
  }).map(other => ({ id: other.id, points: other.polygon!.map(point => point.join()).join(' '), self: other.id === room.id }));
  return { box, shapes, dot: own ? null : room.centroid };
}
