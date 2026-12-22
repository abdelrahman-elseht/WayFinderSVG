// Owns: what a closure would do before staff close it (T806, plan section 11, rule 12): from each place where visitors start, the places that can be
// reached now and could not be any more. Asked on the same graphs visitors get (journey.ts), so the list and their routes agree.
// Client safe, pure. Does not own: how it is shown (components/admin/venue/closures).
// Tests: tests/integration/closures.test.ts
import type { FloorBundle, Localized } from '@wayfinding/map-engine';
import { walkDistances } from '@wayfinding/routing';
import { insideArea, type RoutingClosure } from '../../../packages/routing/src/apply-closures';
import type { LinkablePoint } from '../../../packages/routing/src/attach-point';
import { journeyOf } from './journey';
import { walkTo } from './nearest-place';

export interface ImpactStart { id: string; name: Localized; floorId: string; node: string | null; point?: LinkablePoint; /** A screen or a QR sticker stands here. */ fixed: 'screen' | 'qr' | 'default' }
export interface ImpactPlace { id: string; name: Localized; code: string; floorId: string; node: string | null; point?: LinkablePoint }
export interface Impact {
  start: ImpactStart;
  /** Reachable now, not after. */
  lost: ImpactPlace[];
  /** Nothing at all can be reached from here any more: the area covers it, or cuts it off. */
  cutOff: boolean;
}

function reachable(start: ImpactStart, places: readonly ImpactPlace[], bundles: readonly FloorBundle[], closures: readonly RoutingClosure[]): Set<string> {
  const from = { bundles, startFloorId: start.floorId, startNode: start.node, startPoint: start.point, accessibleOnly: false, closures };
  const found = new Set<string>();
  for (const { floorData: { floor } } of bundles) {
    const here = places.filter(place => place.floorId === floor.id && place.id !== start.id);
    if (!here.length) continue;
    const journey = journeyOf({ ...from, destinationFloorId: floor.id, destinationNode: null });
    const walks = journey?.ways.map(way => walkDistances(way.graph, journey.startNode, { unsafeGeometry: journey.unsafeGeometry })) ?? [];
    for (const place of here) if (place.point ? walkTo(from, { id: place.id, floorId: place.floorId, doorNodeId: null, point: place.point }) !== null : walks.some(walk => walk.has(place.node ?? ''))) found.add(place.id);
  }
  return found;
}

/** One entry per start that loses something. `closures`: already in force. */
export function closureImpact(input: { closure: RoutingClosure; closures: readonly RoutingClosure[]; starts: readonly ImpactStart[]; places: readonly ImpactPlace[]; bundles: readonly FloorBundle[] }): Impact[] {
  const { closure, closures, starts, places, bundles } = input;
  return starts.flatMap(start => {
    const before = reachable(start, places, bundles, closures);
    const after = reachable(start, places, bundles, [...closures, closure]);
    const lost = places.filter(place => before.has(place.id) && !after.has(place.id));
    const covered = closure.kind === 'corridor' && closure.floorId === start.floorId && !!start.point && insideArea(start.point.point, closure.area);
    const cutOff = covered || (before.size > 0 && after.size === 0);
    return lost.length || cutOff ? [{ start, lost, cutOff }] : [];
  });
}
