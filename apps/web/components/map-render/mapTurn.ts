// Owns: the pure maths of turning the map about the vertical axis (D173): angle wrapping, the two-finger twist threshold, the 180 degree
// flip that keeps roof names readable (and the quarter turns that keep roof logos upright), with a margin so nothing flickers at the edge.
// No React, no three.js objects, no DOM.
// Does not own: the camera and its input (MapTurn.tsx), the pad (padModel.ts) or the roof meshes (roofNamesModel.ts, roofLogosModel.ts).
// Tests: tests/unit/map-turn-model.test.ts
import { CAMERA_OFFSET_XYZ } from './roofPlan';
import type { RoofLabelLayout } from './roofTextLayout';

const [OX, OY, OZ] = CAMERA_OFFSET_XYZ;
/** The camera's angle about the vertical axis in the default view, from +z toward +x. */
export const DEFAULT_AZIMUTH = Math.atan2(OX, OZ);
/** The fixed tilt: the camera's height angle above the floor, and the same as a polar angle from straight up. */
export const ELEVATION = Math.atan2(OY, Math.hypot(OX, OZ));
export const POLAR_ANGLE = Math.PI / 2 - ELEVATION;
/** One press of the "Turn the map" button. */
export const TURN_STEP = Math.PI / 4;
/** Two fingers must twist this far before the map turns, so a plain pinch never turns it. */
export const TWIST_START = 9 * Math.PI / 180;
/** A name turns over only once it is this far past upside down's edge. */
export const FLIP_MARGIN = 8 * Math.PI / 180;

/** The same angle in (-pi, pi], so a difference of two angles is the shorter way round. */
export const wrapAngle = (angle: number) => { const a = Math.atan2(Math.sin(angle), Math.cos(angle)); return a === -Math.PI ? Math.PI : a; };

/**
 * Follows the direction of the line between two fingers. `move` returns how far the map turns for this movement: nothing until the twist has
 * passed TWIST_START, then only what is new (no jump at the start). Screen angles: positive is clockwise.
 */
export function createTwist(start: number) {
  let last = start; let total = 0; let engaged = false;
  return { move(angle: number): number {
    const step = wrapAngle(angle - last); last = angle;
    if (engaged) return step;
    total += step;
    if (Math.abs(total) >= TWIST_START) engaged = true;
    return 0;
  } };
}

const atDefault = (azimuth: number) => Math.abs(wrapAngle(azimuth - DEFAULT_AZIMUTH)) < 1e-3;
/** Screen direction (x right, y up) of a floor-plan vector (x, z) seen from `azimuth`. */
const onScreen = (x: number, z: number, azimuth: number, tilt: number) => {
  const sin = Math.sin(azimuth); const cos = Math.cos(azimuth);
  return [x * cos - z * sin, (-x * sin - z * cos) * tilt] as const;
};

/** Whether a text whose baseline is (x, z) is drawn turned by 180 degrees. `flipped` is its state now. */
export function nextFlip(flipped: boolean, x: number, z: number, azimuth: number): boolean {
  if (atDefault(azimuth)) return false; // the planned text is readable there
  const [sx, sy] = onScreen(x, z, azimuth, Math.sin(ELEVATION));
  const reading = (flipped ? -sx : sx) / (Math.hypot(sx, sy) || 1);
  return reading < -Math.sin(FLIP_MARGIN) ? !flipped : flipped;
}

/** Clockwise quarter turns (0..3) that keep a square picture whose own right is (x, z) upright. `turns` is its state now. */
export function nextQuarter(turns: number, x: number, z: number, azimuth: number): number {
  if (atDefault(azimuth)) return 0;
  // Each clockwise quarter turn takes (x, z) to (-z, x).
  const [cx, cz] = [[x, z], [-z, x], [-x, -z], [z, -x]][turns];
  const [sx, sy] = onScreen(cx, cz, azimuth, 1);
  const angle = Math.atan2(sy, sx);
  if (Math.abs(angle) <= Math.PI / 4 + FLIP_MARGIN) return turns;
  return (turns + Math.round(angle / (Math.PI / 2)) + 4) % 4;
}

/** One quad of roof text or one roof logo: where its vertices start, what it was planned from, and its state. */
export interface TurnQuad { base: number; layout: RoofLabelLayout; original: Float32Array; flipped: boolean; turns: number }
export const turnQuad = (position: Float32Array, base: number, layout: RoofLabelLayout): TurnQuad => ({ base, layout, original: position.slice(base * 3, base * 3 + 12), flipped: false, turns: 0 });

/** One flip state per planned label, shared by the names and logos meshes so a logo always stays beside its name. */
const flips = new WeakMap<RoofLabelLayout, boolean>();

/**
 * Rewrites the positions of the quads that have to change for this direction: a half turn about the label's centre, and for logos
 * (`upright`) quarter turns of the picture about its own centre. `center` and `scale` take plan units to scene units. True when anything moved.
 */
export function turnRoofQuads(position: Float32Array, quads: readonly TurnQuad[], azimuth: number, center: readonly [number, number], scale: number, upright = false): boolean {
  let changed = false;
  for (const quad of quads) {
    const { layout, original, base } = quad; const [bx, bz] = layout.baseline;
    const flipped = nextFlip(flips.get(layout) ?? false, bx, bz, azimuth); flips.set(layout, flipped);
    let turns = 0;
    if (upright) {
      const sign = flipped ? -1 : 1;
      turns = nextQuarter(quad.turns, sign * (original[3] - original[0]), sign * (original[5] - original[2]), azimuth);
    }
    if (flipped === quad.flipped && turns === quad.turns) continue;
    quad.flipped = flipped; quad.turns = turns; changed = true;
    const px = (layout.center[0] - center[0]) / scale; const pz = (layout.center[1] - center[1]) / scale;
    for (let k = 0; k < 4; k++) {
      const from = ((k + turns) % 4) * 3; const to = (base + k) * 3;
      position[to] = flipped ? 2 * px - original[from] : original[from];
      position[to + 2] = flipped ? 2 * pz - original[from + 2] : original[from + 2];
    }
  }
  return changed;
}
