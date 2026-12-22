// Owns: the rounding of wall points that visitors receive (D058). Its own file so that browser code (the CMS Points tab) can check a link against the
// same walls without pulling in the server's bundle code.
// Does not own: which bundle data is public (public-navigation-bundle.ts).
import type { NavigationGraph } from '@wayfinding/map-engine';

/** Wall points go to visitors at 0.1 drawing units (D058): the source keeps float32 noise such as 633.09009, about two thirds of the floor payload.
 * Every route between two rooms keeps the same status, nodes and smoothed line (tests/unit/public-navigation-bundle.test.ts). Navigable areas keep
 * full precision, because rounding can fold a thin polygon edge and the route validator then rejects the whole floor. */
export const PUBLIC_WALL_DECIMALS = 1;
const wallScale = 10 ** PUBLIC_WALL_DECIMALS;
const roundCoordinate = (value: number) => Math.round(value * wallScale) / wallScale;
export function roundedWalls(walls: NavigationGraph['walls']): NavigationGraph['walls'] {
  if (!Array.isArray(walls)) return walls;
  return walls.map(wall => Array.isArray(wall)
    ? wall.map(point => Array.isArray(point) && point.every(Number.isFinite) ? [roundCoordinate(point[0]), roundCoordinate(point[1])] : point)
    : wall) as NavigationGraph['walls'];
}
