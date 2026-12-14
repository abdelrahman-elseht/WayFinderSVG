// Owns: the pure maths of the room pop-up (D034): card placement around a projected block, the Follow view approach growth, and the
// critically damped follow. No DOM, no three.js, no React, so every number here is unit-tested (tests/unit/room-popup-model.test.ts).
// Does not own: projection and style writes (../map-render/RoomPopupDriver.tsx), the DOM (RoomPopup.tsx), shared state (popupBridge.ts).
// Units: screen pixels in the map workspace's coordinate frame; route distances in plan units (floor.metersPerUnit is null, so never metres).

/** Fixed design values. Tail and gap in px at the design size (320 px card, unit 1); growth window in plan units of remaining route; scales in 0..1. */
export const POPUP = {
  /** Design width of the card (mockup popup-option-a-v5). The CSS card is this wide times the 4K and text-size zoom; `unit` below is that factor. */
  cardW: 320,
  /** Design height of the photo hero. */
  heroH: 196,
  /** Distance between the block edge and the card edge; the tail tip touches the block, the tail is an 18 px diamond whose centre is 1 px outside the card edge, so its tip reaches the block. */
  tail: 13,
  /** Keep the card this far inside the workspace. */
  margin: 12,
  /** The tail must stay this far from a card corner (card radius 24 + half the tail). */
  tailInset: 33,
  /** Follow view: remaining route length where the label has fully grown into the card, and where growth begins (capped by the route itself).
   *  250 plan units is about one second of normal playback (measured in artifacts/perf/d8b-popup-design-2026-12-14/notes.md). */
  growNear: 90,
  growFar: 340,
  /** A route shorter than growFar / this factor starts partly grown, so the window never exceeds a share of the route. */
  growShareOfRoute: .8,
  /** The card at the start of growth, as a share of its full size (mockup: scale .36 from the bottom centre). */
  minScale: .36,
  /** The label scales up by this much while it fades (mockup: 1.35). */
  labelGrow: 1.35,
  /** Content rise in px while it fades in (mockup: 6). */
  rise: 6,
  /** The morph in the mockup's own phases: of a 3.4 s cycle the grow phase is 22%..52%. These are in units of that grow phase (30% of the cycle = 1):
   *  the plate is in by .4, the label is gone by .533, the content fades in from .533 to 1.133 (56% of the cycle, so just after the card is full size).
   *  A growth value 0..1 is mapped onto 0..morphEnd. */
  plateIn: .4,
  labelOut: 16 / 30,
  morphEnd: 34 / 30,
  /** Position smoothing time (s) of the critically damped follow used in Follow view. */
  smoothTime: .09,
  /** A jump bigger than this (px) is a new target or a floor change: snap instead of gliding. */
  snapDistance: 360,
};

export type Side = 'above' | 'below' | 'left' | 'right';
export type Extents = { minX: number; maxX: number; minY: number; maxY: number };
export type Bounds = { left: number; top: number; right: number; bottom: number };
export type Placement = {
  side: Side;
  /** Tail tip (shell origin), px. */
  ax: number; ay: number;
  /** Card top-left relative to the tail tip, px, before the shell scale. */
  ox: number; oy: number;
  fits: boolean;
};

export const clamp = (value: number, low: number, high: number) => high < low ? (low + high) / 2 : Math.min(high, Math.max(low, value));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export function smoothstep(edge0: number, edge1: number, x: number) {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Where the card goes. Order of preference: above the block top, below the block bottom, then beside it (the reading side first:
 * right in LTR, left in RTL). The first side where the whole card fits wins; the previous side is kept while it still fits, so the
 * card does not flip back and forth at a boundary. When nothing fits the side with the least overflow is used and the card is
 * clamped on screen. `scale` is the shell scale (Follow growth): the card's on-screen size is size * scale. `unit` is the CSS zoom of the card
 * (4K and text size) which the tail gap and tail inset follow.
 */
export function placeCard(ext: Extents, size: { w: number; h: number }, bounds: Bounds, options: { rtl?: boolean; scale?: number; unit?: number; previous?: Side | null } = {}): Placement {
  const { rtl = false, scale = 1, unit = 1, previous = null } = options;
  const { tail, margin, tailInset } = POPUP;
  const w = size.w * scale; const h = size.h * scale; const T = tail * unit * scale; const inset = tailInset * unit * scale;
  const left = bounds.left + margin; const right = bounds.right - margin; const top = bounds.top + margin; const bottom = bounds.bottom - margin;
  const cx = clamp((ext.minX + ext.maxX) / 2, left + inset, right - inset);
  const cy = clamp((ext.minY + ext.maxY) / 2, top + inset, bottom - inset);
  const overflow = {
    above: Math.max(0, top - (ext.minY - T - h)),
    below: Math.max(0, ext.maxY + T + h - bottom),
    right: Math.max(0, ext.maxX + T + w - right),
    left: Math.max(0, left - (ext.minX - T - w)),
  } satisfies Record<Side, number>;
  const order: Side[] = rtl ? ['above', 'below', 'left', 'right'] : ['above', 'below', 'right', 'left'];
  let side = order.find(candidate => overflow[candidate] === 0) ?? null;
  // Keep the previous side while it overflows by no more than the margin (the card then touches the bound, never crosses it).
  if (previous && overflow[previous] <= margin) side = previous;
  const fits = side !== null;
  if (!side) side = order.reduce((best, candidate) => overflow[candidate] < overflow[best] ? candidate : best, order[0]);
  // When nothing fits the card still stays on screen (it may then overlap the block; the tail is dropped by the caller).
  const keepOn = (start: number, length: number, low: number, high: number) => clamp(start, low, high - length) - start;

  // Offsets are in unscaled card px, because the shell scale multiplies them.
  if (side === 'above' || side === 'below') {
    const ay = side === 'above' ? ext.minY : ext.maxY;
    const dx = clamp(0, left - (cx - w / 2), right - (cx + w / 2)); // shift that keeps the card inside
    const tailShift = clamp(dx, -(w / 2 - inset), w / 2 - inset);   // the tail stays inside the card, away from the corners
    const ox = (-w / 2 + tailShift) / scale;
    let oy = side === 'above' ? -(T + h) / scale : T / scale;
    if (!fits) oy += keepOn(ay + oy * scale, h, top, bottom) / scale;
    return { side, ax: cx, ay, ox, oy, fits };
  }
  const ax = side === 'right' ? ext.maxX : ext.minX;
  const dy = clamp(0, top - (cy - h / 2), bottom - (cy + h / 2));
  const tailShift = clamp(dy, -(h / 2 - inset), h / 2 - inset);
  const oy = (-h / 2 + tailShift) / scale;
  let ox = side === 'right' ? T / scale : -(T + w) / scale;
  if (!fits) ox += keepOn(ax + ox * scale, w, left, right) / scale;
  return { side, ax, ay: cy, ox, oy, fits };
}

/** Follow view growth 0 (compact label) .. 1 (full card) from the route length still to travel, in plan units. */
export function approachGrowth(remaining: number, routeLength: number) {
  const far = Math.min(POPUP.growFar, routeLength * POPUP.growShareOfRoute);
  const near = Math.min(POPUP.growNear, far * .6);
  return 1 - smoothstep(near, far, remaining);
}

export type PopupLook = { scale: number; plateOpacity: number; contentOpacity: number; labelOpacity: number; labelScale: number; /** Content offset in px (it rises into place). */ rise: number };
/**
 * Shell scale, opacities and the small extras for a growth value, after the mockup's morph (popup-option-a-v5): the label fades and swells while the
 * card grows from `minScale`, the plate is in early, and the content fades in last with a short rise. Reduced motion: no scale, a calm cross-fade.
 */
export function popupLook(growth: number, reducedMotion: boolean): PopupLook {
  if (reducedMotion) {
    const fade = smoothstep(.4, .6, growth);
    return { scale: 1, plateOpacity: fade, contentOpacity: fade, labelOpacity: 1 - fade, labelScale: 1, rise: 0 };
  }
  const p = growth * POPUP.morphEnd;
  const gone = smoothstep(0, POPUP.labelOut, p);
  const content = smoothstep(POPUP.labelOut, POPUP.morphEnd, p);
  return {
    // Growth is already eased by approachGrowth, so the scale itself is linear in it.
    scale: lerp(POPUP.minScale, 1, Math.min(1, p)),
    plateOpacity: smoothstep(0, POPUP.plateIn, p),
    contentOpacity: content,
    labelOpacity: 1 - gone,
    labelScale: lerp(1, POPUP.labelGrow, gone),
    rise: POPUP.rise * (1 - content),
  };
}

/** The letter in the label's white circle: G for the ground floor, the level number above it, B below it. */
export const floorBadge = (level: number) => level === 0 ? 'G' : level > 0 ? String(level) : 'B';

/** Critically damped follow of one value (the standard smooth-damp spring). Mutates `state`, returns the new value. */
export type Damper = { value: number; velocity: number };
export function smoothDamp(state: Damper, target: number, smoothTime: number, dt: number) {
  const time = Math.max(.0001, smoothTime);
  const omega = 2 / time; const x = omega * dt;
  const decay = 1 / (1 + x + .48 * x * x + .235 * x * x * x);
  const change = state.value - target;
  const temp = (state.velocity + omega * change) * dt;
  state.velocity = (state.velocity - omega * temp) * decay;
  state.value = target + (change + temp) * decay;
  return state.value;
}
export const damperSettled = (state: Damper, target: number) => Math.abs(state.value - target) < .05 && Math.abs(state.velocity) < .5;
