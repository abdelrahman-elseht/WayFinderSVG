// Owns: the pure maths of the Low reach map pad (D036): the limits, the one-step size of every pad command, the pan basis for any camera
// azimuth, clamping to the floor, easing and the held-button speeds. No React, no three.js objects, no DOM.
// Does not own: moving the real camera (PadCamera.tsx), the buttons (../low-reach/MapPad.tsx) or the camera itself (../FloorMap.tsx Scene).
// Tests: tests/unit/low-reach-pad-model.test.ts

/** The orthographic zoom limits of the kiosk map. FloorMap.tsx passes the same numbers to OrbitControls, so the pad can never go past them. */
export const MAP_MIN_ZOOM = 8;
export const MAP_MAX_ZOOM = 160;
/** One tap: a quarter of the visible map, a 1.25x zoom step, a 15 degree turn, in about 280 ms. */
export const PAD_STEP = { panFraction: .25, zoomFactor: 1.25, rotateRad: Math.PI / 12, durationMs: 280 } as const;
/** Holding a button after the first step: per second. */
export const PAD_HOLD = { panFraction: .7, zoomFactor: 2, rotateRad: Math.PI / 3, delayMs: 350 } as const;
/** The plan view may be turned this far either side of the default view; past 60 degrees the roof names would read upside down. */
export const PAD_MAX_ROTATION = Math.PI / 3;

export type PadCommand = 'pan-up' | 'pan-down' | 'pan-left' | 'pan-right' | 'zoom-in' | 'zoom-out' | 'rotate-left' | 'rotate-right';
export const PAD_COMMANDS: readonly PadCommand[] = ['pan-up', 'pan-down', 'pan-left', 'pan-right', 'zoom-in', 'zoom-out', 'rotate-left', 'rotate-right'];
export interface PadPose { x: number; z: number; zoom: number; azimuth: number }
export interface PadView { viewWidth: number; viewHeight: number; elevation: number; defaultAzimuth: number; halfWidth: number; halfDepth: number }

/** Ground-plane unit vectors of the screen's up and right directions for a camera at `azimuth` (angle of the camera's offset from +z toward +x). */
export function panBasis(azimuth: number) {
  const sin = Math.sin(azimuth); const cos = Math.cos(azimuth);
  return { up: { x: -sin, z: -cos }, right: { x: cos, z: -sin } };
}
export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
/** Ease-out cubic: a quick start that settles. */
export const easeOut = (progress: number) => 1 - (1 - clamp(progress, 0, 1)) ** 3;

/** The pose's x and z kept inside the floor's rectangle, zoom inside the map limits and the azimuth inside the rotation limit. */
export function clampPose(pose: PadPose, view: PadView): PadPose {
  return {
    x: clamp(pose.x, -view.halfWidth, view.halfWidth), z: clamp(pose.z, -view.halfDepth, view.halfDepth),
    zoom: clamp(pose.zoom, MAP_MIN_ZOOM, MAP_MAX_ZOOM),
    azimuth: clamp(pose.azimuth, view.defaultAzimuth - PAD_MAX_ROTATION, view.defaultAzimuth + PAD_MAX_ROTATION),
  };
}

/** `amount` is 1 for one tap and dt * hold rate / step for a held button, so one code path serves both. */
export function applyCommand(pose: PadPose, command: PadCommand, view: PadView, scale = 1, rates: { pan: number; zoom: number; rotate: number } = { pan: PAD_STEP.panFraction, zoom: PAD_STEP.zoomFactor, rotate: PAD_STEP.rotateRad }): PadPose {
  const basis = panBasis(pose.azimuth);
  // A ground step toward the screen's top shows only sin(elevation) of its length, so it is divided back out.
  const along = (fraction: number, axis: 'up' | 'right') => {
    const length = axis === 'right' ? view.viewWidth / pose.zoom : view.viewHeight / pose.zoom / Math.sin(view.elevation);
    return fraction * length * scale;
  };
  let next = pose;
  switch (command) {
    case 'pan-up': next = { ...pose, x: pose.x + basis.up.x * along(rates.pan, 'up'), z: pose.z + basis.up.z * along(rates.pan, 'up') }; break;
    case 'pan-down': next = { ...pose, x: pose.x - basis.up.x * along(rates.pan, 'up'), z: pose.z - basis.up.z * along(rates.pan, 'up') }; break;
    case 'pan-right': next = { ...pose, x: pose.x + basis.right.x * along(rates.pan, 'right'), z: pose.z + basis.right.z * along(rates.pan, 'right') }; break;
    case 'pan-left': next = { ...pose, x: pose.x - basis.right.x * along(rates.pan, 'right'), z: pose.z - basis.right.z * along(rates.pan, 'right') }; break;
    case 'zoom-in': next = { ...pose, zoom: pose.zoom * rates.zoom ** scale }; break;
    case 'zoom-out': next = { ...pose, zoom: pose.zoom / rates.zoom ** scale }; break;
    case 'rotate-left': next = { ...pose, azimuth: pose.azimuth - rates.rotate * scale }; break;
    case 'rotate-right': next = { ...pose, azimuth: pose.azimuth + rates.rotate * scale }; break;
  }
  return clampPose(next, view);
}

/** Held button: the same command at the per-second hold rates, advanced by `seconds`. */
export const holdRates = { pan: PAD_HOLD.panFraction, zoom: PAD_HOLD.zoomFactor, rotate: PAD_HOLD.rotateRad };

/** Linear blend of two poses (the azimuth too: the turn is far below 180 degrees). */
export function blendPose(from: PadPose, to: PadPose, progress: number): PadPose {
  return { x: from.x + (to.x - from.x) * progress, z: from.z + (to.z - from.z) * progress, zoom: from.zoom * (to.zoom / from.zoom) ** progress, azimuth: from.azimuth + (to.azimuth - from.azimuth) * progress };
}

/** Whether a projected point (normalised device coordinates, -1..1) is comfortably inside the picture, so room stepping pans only when it must. */
export const inComfortableView = (ndcX: number, ndcY: number) => Math.abs(ndcX) <= .72 && Math.abs(ndcY) <= .68;
