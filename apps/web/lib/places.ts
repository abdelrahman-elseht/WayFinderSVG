// Owns: treating a point without a block (ATM, exit, desk, QR sticker, screen) as a place a visitor can search, select, start from or go to (T204).
// A point becomes a room-shaped record, so everything that finds a place by id (selects, search, keyboard, Low reach, card, speech) works with both.
// Differences from a room: no polygon, its floor's name in place of a room code, its name is staff's own text, and its node comes from point-graph.ts.
// Does not own: the points themselves (lib/venue), drawing them (map-render/PointMarkers.tsx) or routes (point-graph.ts).
import type { Room } from '@wayfinding/map-engine';
import type { LinkablePoint } from '../../../packages/routing/src/attach-point';
import type { PointIcon } from './facility-icons';
import type { VenuePoint } from './venue';

export type LinkedPoint = VenuePoint & LinkablePoint;
export type PointPlace = Room & { venuePoint: LinkedPoint };

const PREFIX = 'point:';
export const pointPlaceId = (pointId: string) => `${PREFIX}${pointId}`;
/** The id a room or point has in the published data, from the id the page uses for the place. */
export const publishedId = (placeId: string) => placeId.startsWith(PREFIX) ? placeId.slice(PREFIX.length) : placeId;
export const isPointPlace = (place: object | null | undefined): place is PointPlace => !!place && 'venuePoint' in place;
export const pointIcon = (point: VenuePoint): PointIcon => point.facility ?? 'place';

/** A QR sticker or a screen is a place to start from, not somewhere to go, so lists, search and the map leave it out unless it is also a facility. */
export const isListedPoint = (point: VenuePoint): boolean => !!point.facility || (!point.qr && !point.screenId);

/** Published points of one building as places. Points without a link are never published; the check keeps a hand-edited file harmless. */
export function pointPlaces(points: readonly VenuePoint[], buildingId: string, floorName: (floorId: string) => string): PointPlace[] {
  return points.flatMap((point): PointPlace[] => point.active && point.link ? [{
    id: pointPlaceId(point.id), code: floorName(point.floorId), buildingId, floorId: point.floorId, name: point.name, category: 'service', polygon: null, geometryRef: null, centroid: point.point,
    doorNodeId: null, aliases: [], public: true, geometryStatus: 'unknown', contentRef: '', provenance: [], venuePoint: point as LinkedPoint,
  }] : []);
}
