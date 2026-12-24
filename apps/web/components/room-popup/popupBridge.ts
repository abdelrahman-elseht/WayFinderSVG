// Owns: the small mutable object shared by the pop-up's DOM (RoomPopup.tsx), the render loop (../map-render/RoomPopupDriver.tsx) and the
// Follow view camera (../map-render/FollowCamera.tsx). It is a plain object, not React state: the loop reads it every frame and React
// writes it only when a room opens, closes or the layout is measured, so no render happens per frame (D034).
// Does not own: the maths (popupModel.ts), the DOM markup (RoomPopup.tsx) or projection (RoomPopupDriver.tsx).
import type { Bounds, Damper, Side } from './popupModel';

/** A block's footprint in scene units: x,z pairs, and the two heights the pop-up measures (roof and ground). */
export interface PopupTarget { id: string; ring: Float32Array; roofY: number; baseY: number }

export interface PopupProbe {
  side?: Side | null; covered?: number; legacySide?: Side | null; legacyCovered?: number; others?: number;
  /** Share (0..1) of the card's area that lies over other blocks' outlines, for the card as placed and for the old fixed side order. */
  /** Input: place the card with the old fixed side order, to measure what it replaced. */
  useLegacy?: boolean;
  coveredShare?: number; legacyShare?: number; key?: string | null;
  /** Card rectangle as placed, workspace pixels. */
  rect?: { left: number; top: number; right: number; bottom: number };
  /** The selected block's projected outline, workspace pixels. */
  block?: { left: number; top: number; right: number; bottom: number };
}

export interface PopupBridge {
  // DOM, set by RoomPopup while mounted.
  shell: HTMLElement | null; card: HTMLElement | null; plate: HTMLElement | null; content: HTMLElement | null; tail: HTMLElement | null; labelShell: HTMLElement | null;
  /** Room whose block the pop-up hangs on; null when closed. */
  targetId: string | null;
  /** Room whose approach drives the Follow growth (the route destination); growth applies only when it is the target. */
  growthId: string | null;
  /** D039: a route is in progress and the visitor has not opened the card: the loop keeps the compact label (a chip) instead of the card when Follow view does not drive the growth. */
  minimized: boolean;
  /** The whole card does not fit above the route card: the loop keeps the label, whatever the Follow view says, until it fits. */
  tight: boolean;
  rtl: boolean; reducedMotion: boolean;
  /** D-academy-7: the card is a bottom sheet placed by CSS; the loop only places the name pill over the block. */
  sheet?: boolean;
  /** The visitor has paused the route (not while dragging the route bar): a card that has begun to grow finishes opening. */
  paused: boolean;
  // Layout, measured by RoomPopup on resize (never per frame).
  /** Rectangles (workspace pixels) the card keeps off: edge controls and the directory drawer, measured with the layout. */
  avoid: { left: number; top: number; right: number; bottom: number }[];
  bounds: Bounds; /** The bounds less the search bar, the bottom row and the zoom buttons: for a card that does not fit beside its block. */ clear: Bounds; canvasLeft: number; canvasTop: number; cardW: number; cardH: number;
  /** The card's height with its description closed: what its side and shift are decided with. 0 until measured (cardH is used). */
  baseH: number;
  /** The card's CSS zoom (4K scale times text size): measured card width over the 320 px design width. The tail gap follows it. */
  unit: number;
  /** The label pill's measured width, and how far it reaches above its anchor: the loop keeps all of it between the bounds. */
  labelW: number; labelH: number;
  /** True from the moment RoomPopup defers its measurement to the next frame until it has run (D038): the loop waits instead of placing the card with stale bounds. */
  measurePending?: boolean;
  /** Every block footprint of the floor, set by the Scene's driver: the card keeps off the blocks it is not about (D042). */
  all: (() => readonly PopupTarget[]) | null;
  /** Dev and tests only: when an object, the loop writes the chosen side, the blocks it covers and what the old fixed order would have covered. */
  probe?: PopupProbe;
  /** Footprint lookup for a room id, set by the Scene's driver. */
  resolve: ((id: string) => PopupTarget | null) | null;
  /** Asks the canvas for one more frame (set by the Scene's driver). */
  invalidate: (() => void) | null;
  /** True while FollowCamera is mounted: it then drives the pop-up with the camera that is drawn. */
  followMounted: boolean;
  // Loop state.
  state: {
    /** How open the card is kept by a pause (0: not kept). It holds through Continue, so the card never shrinks back. */
    held: number;
    side: Side | null; fullSide: Side | null; fullKey: string | null; fits: boolean; targetId: string | null; live: boolean; labelVisible: boolean; cardVisible: boolean;
    /** Smoothed outputs: shell anchor, card offset, label anchor. */
    ax: Damper; ay: Damper; ox: Damper; oy: Damper; lx: Damper; ly: Damper; seeded: boolean;
  };
}

const damper = (): Damper => ({ value: 0, velocity: 0 });
export function createPopupBridge(): PopupBridge {
  return {
    shell: null, card: null, plate: null, content: null, tail: null, labelShell: null, targetId: null, growthId: null, minimized: false, tight: false, rtl: false, reducedMotion: false, paused: false,
    avoid: [], bounds: { left: 0, top: 0, right: 0, bottom: 0 }, clear: { left: 0, top: 0, right: 0, bottom: 0 }, canvasLeft: 0, canvasTop: 0, cardW: 320, cardH: 500, baseH: 0, unit: 1, labelW: 180, labelH: 44,
    resolve: null, all: null, invalidate: null, followMounted: false,
    state: { held: 0, side: null, fullSide: null, fullKey: null, fits: true, targetId: null, live: false, labelVisible: false, cardVisible: false, ax: damper(), ay: damper(), ox: damper(), oy: damper(), lx: damper(), ly: damper(), seeded: false },
  };
}
