// Owns: what a lift or escalator is called to a visitor (T805): "the right lift" when two lifts stand side by side (S15: seen facing the doors), its
// own name otherwise, and for an escalator the way it runs. Worked out per floor from the landings and the casings in the drawing.
// Does not own: the wording (packages/i18n, components/closures/closure-text.ts) or which lift a route takes.
// Tests: tests/integration/closures.test.ts
import type { Localized, MapFeature, NavigationNode, Point } from '@wayfinding/map-engine';

export interface LandingName {
  type: 'elevator' | 'escalator';
  name: Localized;
  side?: 'left' | 'right';
  direction?: 'up' | 'down';
  /** Its name is needed to tell it from another one on this floor that goes the same way. */
  needsName: boolean;
}
export interface NamedFloor { nodes: readonly NavigationNode[]; features: readonly MapFeature[] }

/** A landing stands at most this far (drawing units) from its casing. */
const NEAR_CASING = 80;
/** Two lifts further apart than this are not "the left and the right one". */
const SAME_BANK = 150;

const centre = (polygon: readonly Point[]): Point => {
  const xs = polygon.map(p => p[0]), ys = polygon.map(p => p[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
};
const isLanding = (node: NavigationNode) => (node.type === 'elevator' || node.type === 'escalator') && !!node.transitionId;

/** The drawn lift or escalator a landing belongs to: the nearest one of its kind. */
export function casingOf(node: NavigationNode, features: readonly MapFeature[]): MapFeature | null {
  let best: MapFeature | null = null, nearest = NEAR_CASING;
  for (const feature of features) {
    if (feature.kind !== node.type) continue;
    const xs = feature.polygon.map(p => p[0]), ys = feature.polygon.map(p => p[1]);
    const dx = Math.max(Math.min(...xs) - node.point[0], 0, node.point[0] - Math.max(...xs)), dy = Math.max(Math.min(...ys) - node.point[1], 0, node.point[1] - Math.max(...ys));
    const distance = Math.hypot(dx, dy);
    if (distance < nearest) { best = feature; nearest = distance; }
  }
  return best;
}
export const casingCentre = (feature: MapFeature): Point => centre(feature.polygon);

/** Which of two lifts stands on the right, facing the doors; null when they are not side by side. */
function rightOfTwo([a, b]: NavigationNode[], features: readonly MapFeature[]): NavigationNode | null {
  const cars = [casingOf(a, features), casingOf(b, features)];
  if (!cars[0] || !cars[1] || cars[0] === cars[1] || Math.hypot(a.point[0] - b.point[0], a.point[1] - b.point[1]) > SAME_BANK) return null;
  const [ca, cb] = [centre(cars[0].polygon), centre(cars[1].polygon)];
  // From the landings towards the cars, averaged; drawing y points down, so the right hand of (x, y) is (-y, x).
  const facing: Point = [ca[0] + cb[0] - a.point[0] - b.point[0], ca[1] + cb[1] - a.point[1] - b.point[1]];
  const length = Math.hypot(...facing);
  if (!length) return null;
  const across = ((cb[0] - ca[0]) * -facing[1] + (cb[1] - ca[1]) * facing[0]) / length;
  const along = ((cb[0] - ca[0]) * facing[0] + (cb[1] - ca[1]) * facing[1]) / length;
  return Math.abs(across) <= Math.abs(along) ? null : across > 0 ? b : a;
}

/** Every lift and escalator landing of one floor, by node id. */
export function landingNames({ nodes, features }: NamedFloor): ReadonlyMap<string, LandingName> {
  const landings = nodes.filter(isLanding);
  const lifts = landings.filter(node => node.type === 'elevator');
  const right = lifts.length === 2 ? rightOfTwo(lifts, features) : null;
  return new Map(landings.map(node => {
    const type = node.type as LandingName['type'];
    const own = node.transitionName ?? '';
    // The drawing names a car "Lift 4 / مصعد 4" on the floors where it is labelled; elsewhere the landing's own name stands.
    const drawn = casingOf(node, features)?.name;
    const name = drawn && drawn.en === own ? drawn : { en: own, ar: own };
    const side = right && type === 'elevator' ? node === right ? 'right' as const : 'left' as const : undefined;
    const rivals = landings.filter(other => other !== node && other.type === type && (type === 'elevator' || other.transitionDirection === node.transitionDirection));
    return [node.id, { type, name, ...(side && { side }), ...(node.transitionDirection && { direction: node.transitionDirection }), needsName: rivals.length > 0 && !side }];
  }));
}
