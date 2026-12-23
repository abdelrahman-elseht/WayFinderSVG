// Owns: the pure maths of the room pop-up (D034): card placement around a projected block, the Follow view approach growth, and the
// critically damped follow. No DOM, no three.js, no React, so every number here is unit-tested (tests/unit/room-popup-model.test.ts).
// Does not own: projection and style writes (../map-render/RoomPopupDriver.tsx), the DOM (RoomPopup.tsx), shared state (popupBridge.ts).
// Units: screen pixels in the map workspace's coordinate frame; route distances in plan units (floor.metersPerUnit is null, so never metres).

/** Fixed design values. Tail and gap in px at the design size (320 px card, unit 1); growth window in plan units of remaining route; scales in 0..1. */
export const POPUP = {
  /** Design width of the card (mockup popup-option-a-v5). The CSS card is this wide times the 4K and text-size zoom; `unit` below is that factor. */
  cardW: 320,
  /** Design height of the photo hero. */
  heroH: 232,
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
  /** A paused card's time to finish growing: the mockup's grow phase (30% of its 3.4 s cycle). */
  openSeconds: 1,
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

/** Card zoom for a screen (D042): 1 at 1080 px of height (a 320 px card), growing with the screen, never over a quarter of the width, never below .8. */
export const fitZoom = (width: number, height: number) => Math.round(clamp(Math.min(height / 1080, width * .22 / POPUP.cardW), .8, 2.4) * 1000) / 1000;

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
  /** Free placement only: the candidate (side, lateral step), so the next frame can keep it. */
  key?: string;
};

export const clamp = (value: number, low: number, high: number) => high < low ? (low + high) / 2 : Math.min(high, Math.max(low, value));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export function smoothstep(edge0: number, edge1: number, x: number) {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export type Rect = { left: number; top: number; right: number; bottom: number };
/** The card's screen rectangle for a placement (the same maths the loop uses to write the transform). */
export const cardRect = (placement: Placement, size: { w: number; h: number }, scale = 1): Rect => {
  const x = placement.ax + placement.ox * scale; const y = placement.ay + placement.oy * scale;
  return { left: x, top: y, right: x + size.w * scale, bottom: y + size.h * scale };
};
/** The cost of a card rect: how many other blocks it covers, then how much of them (D042). Lower is better; compared as a number (count * 1e6 + area). */
export type Crowd = (rect: Rect) => number;

/** Sideways shifts (times the card's size across the side's axis) the near search samples (D042, follow-up D018 2026-12-15). */
export const FREE_LATS = [0, .35, -.35, .7, -.7, 1.05, -1.05, 1.5, -1.5] as const;
/** Cost of sliding along the block's edge: a candidate shifted away from the centred spot must beat it by more than this much overlap (px squared per px of shift). */
const SHIFT_COST = 1;

/**
 * Where the card goes: always touching the block edge (user 2026-12-15: the card is always beside the block, never far with a pointer line).
 * The card is tried on every side of the block at several sideways shifts (4 x 9 candidates, so also beside the corners). A candidate is slid
 * into the bounds when its raw spot sticks out sideways, must still fit across the side's axis, and must keep the tail on the block's edge (the
 * tail zone between the block's ends and the card's corner insets must not be empty). `cost` scores a candidate rectangle (overlap with the other
 * blocks and with controls, lower is better; overlapping neighbours is accepted); a small shift cost makes centred candidates win ties, reading
 * order breaks the rest. The previous candidate (`previousKey`) is kept while it costs at most `keepTolerance` more than the best.
 * Null when no touching candidate fits the bounds; the caller then uses `placeCard`, which also touches the block.
 */
export function placeFree(ext: Extents, size: { w: number; h: number }, bounds: Bounds, options: { rtl?: boolean; scale?: number; unit?: number; cost: (rect: Rect) => number; previousKey?: string | null; keepTolerance?: number }): Placement | null {
  const { rtl = false, scale = 1, unit = 1, cost, previousKey = null, keepTolerance = 0 } = options;
  const { tail, margin, tailInset } = POPUP;
  const w = size.w * scale; const h = size.h * scale; const T = tail * unit * scale; const inset = tailInset * unit * scale;
  const left = bounds.left + margin; const right = bounds.right - margin; const top = bounds.top + margin; const bottom = bounds.bottom - margin;
  const midX = (ext.minX + ext.maxX) / 2; const midY = (ext.minY + ext.maxY) / 2;
  const order: Side[] = rtl ? ['above', 'below', 'left', 'right'] : ['above', 'below', 'right', 'left'];
  let best: { placement: Placement; score: number } | null = null; let kept: { placement: Placement; score: number } | null = null;
  for (const side of order) {
    const vertical = side === 'above' || side === 'below';
    for (let li = 0; li < FREE_LATS.length; li++) {
      const shift = FREE_LATS[li] * (vertical ? w : h);
      let x = vertical ? midX - w / 2 + shift : side === 'right' ? ext.maxX + T : ext.minX - T - w;
      let y = vertical ? (side === 'above' ? ext.minY - T - h : ext.maxY + T) : midY - h / 2 + shift;
      if (vertical) { if (y < top || y + h > bottom || w > right - left) continue; x = clamp(x, left, right - w); }
      else { if (x < left || x + w > right || h > bottom - top) continue; y = clamp(y, top, bottom - h); }
      let ax: number; let ay: number;
      if (vertical) {
        ay = side === 'above' ? ext.minY : ext.maxY;
        const lo = Math.max(ext.minX, x + inset); const hi = Math.min(ext.maxX, x + w - inset);
        if (lo > hi) continue;
        ax = clamp(midX, lo, hi);
      } else {
        ax = side === 'right' ? ext.maxX : ext.minX;
        const lo = Math.max(ext.minY, y + inset); const hi = Math.min(ext.maxY, y + h - inset);
        if (lo > hi) continue;
        ay = clamp(midY, lo, hi);
      }
      const rect = { left: x, top: y, right: x + w, bottom: y + h };
      const slide = vertical ? Math.abs(x - (midX - w / 2)) : Math.abs(y - (midY - h / 2));
      const score = cost(rect) + SHIFT_COST * slide;
      const placement: Placement = { side, ax, ay, ox: (x - ax) / scale, oy: (y - ay) / scale, fits: true, key: `${side}:${li}` };
      if (!best || score < best.score) best = { placement, score };
      if (placement.key === previousKey) kept = { placement, score };
    }
  }
  if (best && kept && kept.score <= best.score + keepTolerance) return kept.placement;
  return best?.placement ?? null;
}

/**
 * Where the card goes. A side qualifies when the whole card fits on screen there. Among the qualifying sides the one that covers the fewest other
 * blocks wins (`crowd`, D042); a tie, or no `crowd`, falls back to the reading order: above the block top, below the block bottom, then beside it
 * (the reading side first: right in LTR, left in RTL). The previous side is kept while it still fits and covers no more than the best side plus
 * `keepTolerance`, so the card does not flip back and forth at a boundary. When nothing fits the side with the least overflow is used and the card is
 * clamped on screen. `scale` is the shell scale (Follow growth): the card's on-screen size is size * scale. `unit` is the CSS zoom of the card
 * (screen fit and text size) which the tail gap and tail inset follow.
 */
export function placeCard(ext: Extents, size: { w: number; h: number }, bounds: Bounds, options: { rtl?: boolean; scale?: number; unit?: number; previous?: Side | null; crowd?: Crowd; keepTolerance?: number } = {}): Placement {
  const { rtl = false, scale = 1, unit = 1, previous = null, crowd, keepTolerance = 0 } = options;
  const { tail, margin, tailInset } = POPUP;
  const w = size.w * scale; const h = size.h * scale; const T = tail * unit * scale; const inset = tailInset * unit * scale;
  const left = bounds.left + margin; const right = bounds.right - margin; const top = bounds.top + margin; const bottom = bounds.bottom - margin;
  const cx = clamp((ext.minX + ext.maxX) / 2, left + inset, right - inset);
  const cy = clamp((ext.minY + ext.maxY) / 2, top + inset, bottom - inset);
  // How far each side is from fitting: past either bound along its own axis (a block off screen pushes the card out past the far one too), or,
  // across it, the clamped tail spot missing the block. 0 = the whole card is inside the bounds and touches the block.
  const missX = Math.max(0, ext.minX - cx, cx - ext.maxX); const missY = Math.max(0, ext.minY - cy, cy - ext.maxY);
  const overflow = {
    above: Math.max(missX, top - (ext.minY - T - h), ext.minY - T - bottom),
    below: Math.max(missX, ext.maxY + T + h - bottom, top - (ext.maxY + T)),
    right: Math.max(missY, ext.maxX + T + w - right, left - (ext.maxX + T)),
    left: Math.max(missY, left - (ext.minX - T - w), ext.minX - T - right),
  } satisfies Record<Side, number>;
  const order: Side[] = rtl ? ['above', 'below', 'left', 'right'] : ['above', 'below', 'right', 'left'];
  // When nothing fits the card still stays on screen (it may then overlap the block; the tail is dropped by the caller).
  const keepOn = (start: number, length: number, low: number, high: number) => clamp(start, low, high - length) - start;
  // Offsets are in unscaled card px, because the shell scale multiplies them.
  const build = (side: Side, fits: boolean): Placement => {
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
  };
  const rectOf = (placement: Placement) => cardRect(placement, size, scale);
  const fitting = order.filter(candidate => overflow[candidate] === 0);
  let side: Side | null = null;
  if (fitting.length && crowd) {
    const cost = new Map(fitting.map(candidate => [candidate, crowd(rectOf(build(candidate, true)))] as const));
    side = fitting.reduce((best, candidate) => cost.get(candidate)! < cost.get(best)! ? candidate : best, fitting[0]);
    if (previous && cost.has(previous) && cost.get(previous)! <= cost.get(side)! + keepTolerance) side = previous;
  } else side = fitting[0] ?? null;
  // Keep the previous side while it overflows by no more than the margin (the card then touches the bound, never crosses it).
  if (previous && overflow[previous] <= margin && (!crowd || !fitting.length)) side = previous;
  const fits = side !== null;
  if (!side) side = order.reduce((best, candidate) => overflow[candidate] < overflow[best] ? candidate : best, order[0]);
  return build(side, fits);
}

/**
 * The card as it is now, at the place decided for its CLOSED height (`baseH`): More (and speech opening it) only adds downwards. The top-left corner
 * stays; only when the bottom would leave the bounds does the card move up, as little as needed, and no higher than the top bound (its body then
 * scrolls). `tail` is false when the taller card no longer leaves the tail its place between card and block. Unscaled card px, like `placement`.
 */
export function growDown(placement: Placement, ext: Extents, size: { w: number; h: number }, baseH: number, bounds: Bounds, unit = 1): { placement: Placement; tail: boolean } {
  if (size.h <= baseH) return { placement, tail: true };
  const top = placement.ay + placement.oy;
  const moved = Math.min(top, Math.max(bounds.top + POPUP.margin, bounds.bottom - POPUP.margin - size.h));
  const bottom = moved + size.h; const gap = POPUP.tail * unit; const { side, ay } = placement;
  const tail = side === 'above' ? bottom <= ay - gap + .5 : side === 'below' ? moved >= ay + gap - .5 : ay >= moved && ay <= bottom && !(ext.minY > bottom || ext.maxY < moved);
  return { placement: moved === top ? placement : { ...placement, oy: placement.oy + (moved - top) }, tail };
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
