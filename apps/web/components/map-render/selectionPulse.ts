// Owns: the pulse of the destination block (D050): its period, how far it tints toward white, and the pure value function.
// Does not own: colours (the selection colours come from the map theme), the GPU writes (BlockBatch.tsx) or when a block pulses (WayfindingApp, FloorLayer).
// Tests: tests/unit/selection-pulse.test.ts

/** One full glow cycle, in milliseconds (the user asked for 1.2 to 1.6 s). */
export const PULSE_PERIOD_MS = 1400;
/** The lightest point of the cycle: this fraction of the way from the selection colour to white, in linear light (the colour buffer is linear), which is about #5573A0 on the default navy: the white roof name keeps about 4.9:1 contrast. */
export const PULSE_TINT = .09;
/** Update rate of the pulse on a still scene; during playback the map renders every frame anyway. */
export const PULSE_INTERVAL_MS = 33;

/** 0 at the plain selection colour, 1 at the lightest tint, smooth (cosine) and periodic. Reduced motion: always 0, a steady selection colour. */
export function selectionPulse(timeMs: number, reducedMotion: boolean): number {
  if (reducedMotion) return 0;
  return .5 - .5 * Math.cos(2 * Math.PI * timeMs / PULSE_PERIOD_MS);
}
