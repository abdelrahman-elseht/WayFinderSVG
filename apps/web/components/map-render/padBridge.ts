// Owns: the plain mutable hand-over between the Low reach strip (DOM buttons, ../low-reach/) and the map scene (PadCamera.tsx, inside the
// canvas): the strip calls these, the scene installs the real implementations while it is mounted. Nothing here renders or stores React state,
// so a pad move causes no React render; the camera moves in the render loop.
// Does not own: the maths (padModel.ts) or any camera behaviour (PadCamera.tsx).
import type { Point } from '@wayfinding/map-engine';
import type { PadCommand } from './padModel';

export interface PadBridge {
  /** One eased step (about 280 ms), or an instant one when `reduced`. */
  step: (command: PadCommand, reduced: boolean) => void;
  /** Continuous movement while a button stays down (non-reduced motion only); `release` ends it. */
  hold: (command: PadCommand) => void;
  release: () => void;
  /** Pan so the plan point (floor drawing coordinates) is inside the picture, only if it is not already. */
  reveal: (point: Point, reduced: boolean) => void;
  /** performance.now() of the last pad action, so the route auto-follow does not pull the camera away at once. */
  lastUsed: number;
}

const noop = () => {};
export function createPadBridge(): PadBridge {
  return { step: noop, hold: noop, release: noop, reveal: noop, lastUsed: -1e9 };
}
