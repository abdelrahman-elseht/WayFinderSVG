// TEST DATA ONLY. Points worked out from corridor edges of the B03 graphs: none is the position of a real ATM, exit, desk, code or screen, and none
// may be copied into published files.
import type { FloorBundle, Point } from '@wayfinding/map-engine';
import { pointLinkerFor } from '../../apps/web/lib/point-linking';
import type { VenuePoint } from '../../apps/web/lib/venue';

/** Spots `away` drawing units beside the middle of this floor's longest corridor edges that the walking paths reach. */
export function testSpots(bundle: FloorBundle, count: number, away = 6): Point[] {
  const link = pointLinkerFor(bundle);
  const spots: Point[] = [];
  for (const edge of bundle.graph.edges.filter(item => item.pathType === 'corridor').sort((a, b) => b.distance - a.distance)) {
    const [a, b] = edge.geometry, length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const spot: Point = [(a[0] + b[0]) / 2 - (b[1] - a[1]) / length * away, (a[1] + b[1]) / 2 + (b[0] - a[0]) / length * away];
    if (link(spot)) spots.push(spot);
    if (spots.length === count) break;
  }
  return spots;
}
export function testPoint(bundle: FloorBundle, id: string, spot: Point, patch: Partial<VenuePoint> = {}): VenuePoint {
  return { id, floorId: bundle.floorData.floor.id as VenuePoint['floorId'], point: spot, link: pointLinkerFor(bundle)(spot), name: { en: `TEST ${id}`, ar: `تجربة ${id}` }, qr: false, active: true, ...patch };
}
