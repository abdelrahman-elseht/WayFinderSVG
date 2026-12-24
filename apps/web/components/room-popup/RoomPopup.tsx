'use client';
// Owns: the room pop-up's DOM (D034, D035): a card holding RoomPopupCard, a pointer tail, and the brand-blue label pill used by Follow view.
// It measures its workspace and card on resize, publishes target and layout to the shared bridge, and manages focus (into the card on open,
// back to the opener on close) and Escape. Position, scale and opacity are written by the render loop (../map-render/RoomPopupDriver.tsx),
// never by React, so nothing here re-renders per frame.
// On a screen 600 px wide or less (not the route screen) the card is a bottom sheet (`sheet`, place-sheet.css, D176): CSS places it, the loop
// only places the name pill, and the measure publishes how much of the map the sheet covers.
// Above a route card the whole card must fit, or only the label is shown: never a cut card.
// Does not own: the card content (RoomPopupCard.tsx), placement maths (popupModel.ts), selection state (../WayfindingApp.tsx).
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { DestinationDetailsProps } from '../DestinationDetails';
import { t } from '@wayfinding/i18n';
import { RoomPopupCard } from './RoomPopupCard';
import { POPUP, fitZoom, floorBadge } from './popupModel';
import { pauseCardMedia } from './media-playback';
import type { PopupBridge } from './popupBridge';
import type { CardSpeechController } from './cardSpeech';
import { roomName } from '../../lib/display-name';
import './room-popup.css';
import './place-sheet.css';
import { useHandheld } from '../phone/useHandheld';

/** The card's height as it would be with the description closed. While More is open it is measured with the closed look switched on for a moment
 *  (room-popup.css `[data-measure-closed]`): nothing is painted in between, and the body keeps its scroll. */
function closedHeight(card: HTMLElement): number {
  if (!card.querySelector('.rp-desc-text[data-open]')) return card.offsetHeight;
  const body = card.querySelector<HTMLElement>('.rp-scroll'); const scroll = body?.scrollTop ?? 0;
  card.setAttribute('data-measure-closed', '');
  const height = card.offsetHeight;
  card.removeAttribute('data-measure-closed');
  if (body) body.scrollTop = scroll;
  return height;
}

/** The least height that shows the whole card: description closed, the picture down to the close button's strip, nothing to scroll. */
function leastHeight(card: HTMLElement): number {
  const body = card.querySelector<HTMLElement>('.rp-scroll'); const scroll = body?.scrollTop ?? 0;
  card.setAttribute('data-measure-closed', ''); card.setAttribute('data-measure-least', '');
  const height = card.offsetHeight;
  card.removeAttribute('data-measure-closed'); card.removeAttribute('data-measure-least');
  if (body) body.scrollTop = scroll;
  return height;
}

const NARROW = '(max-width: 600px)';
const narrowMedia = () => typeof window.matchMedia === 'function' ? window.matchMedia(NARROW) : null;
const watchNarrow = (change: () => void) => { const media = narrowMedia(); media?.addEventListener?.('change', change); return () => media?.removeEventListener?.('change', change); };
/** True where the place card is a sheet: a narrow screen (D176), or one in the hand held sideways, where it stands at the side (D177). */
export function useNarrowSheet(): boolean {
  const narrow = useSyncExternalStore(watchNarrow, () => !!narrowMedia()?.matches, () => false);
  return useHandheld() || narrow;
}
/** The gap above an open sheet, and the least height of map that still follows an opened card (below it the map stays framed for the closed one). */
const SHEET_GAP = 8;
const SHEET_MAP_MIN = 160;

/** The sheet's layout. Standing at the side (D177, side-layout.css: narrower than the workspace) it takes the full height, and the name pill keeps
 *  to the map beside it. At the bottom: its tallest size (under the search bar), how much of the map it covers (`--sheet-room`; `--sheet-map` for the camera), and
 *  whether the controls above it still fit (`data-tall`). The name pill stays between the bar and the sheet. */
function measureSheet(bridge: PopupBridge, workspace: HTMLElement, shell: HTMLElement, cardEl: HTMLElement, label: HTMLElement | null) {
  const space = workspace.getBoundingClientRect();
  const bar = document.querySelector('.search-bar')?.getBoundingClientRect();
  const top = bar && bar.height ? Math.max(0, bar.bottom - space.top) : 0;
  const side = cardEl.offsetWidth > 0 && cardEl.offsetWidth < space.width - 1 ? cardEl.offsetWidth : 0;
  shell.style.setProperty('--popup-max-h', `${Math.max(0, side ? space.height : space.height - top - SHEET_GAP)}px`);
  const height = side ? 0 : cardEl.offsetHeight;
  // Beside the panel the name pill has only the map's width (side-layout.css).
  if (side) workspace.style.setProperty('--sheet-free', `${Math.round(space.width - side - SHEET_GAP * 2)}px`); else workspace.style.removeProperty('--sheet-free');
  const free = space.height - top - height;
  const tallness = (selector: string) => workspace.querySelector<HTMLElement>(selector)?.offsetHeight ?? 0;
  // The floors at one side; the reset, wheelchair and Accessibility buttons at the other (the reset button is as high as Accessibility).
  const controls = Math.max(tallness('.map-floor-switch'), tallness('.qa-button') * 2 + tallness('.wc-button') + SHEET_GAP * 2);
  shell.toggleAttribute('data-tall', !side && free < controls + SHEET_GAP * 2);
  workspace.style.setProperty('--sheet-room', `${Math.round(height)}px`);
  workspace.style.setProperty('--sheet-map', `${Math.round(free >= SHEET_MAP_MIN ? height : closedHeight(cardEl) || height)}px`);
  const canvas = workspace.querySelector('[data-testid="floor-map"]')?.getBoundingClientRect();
  bridge.canvasLeft = canvas ? canvas.left - space.left : 0; bridge.canvasTop = canvas ? canvas.top - space.top : 0;
  bridge.bounds = bridge.clear = { left: bridge.rtl ? side : 0, top, right: space.width - (bridge.rtl ? 0 : side), bottom: space.height - height };
  // The controls above the sheet, where they now stand (--sheet-room has just moved them): the name pill keeps off them.
  bridge.avoid = [...workspace.querySelectorAll<HTMLElement>('.map-floor-switch,.qa-button,.wc-button>button,.map-reset')].filter(item => item.checkVisibility?.({ visibilityProperty: true }) !== false)
    .map(item => item.getBoundingClientRect()).filter(r => r.width > 1 && r.height > 1).map(r => ({ left: r.left - space.left, top: r.top - space.top, right: r.right - space.left, bottom: r.bottom - space.top }));
  const pill = label?.querySelector('.room-popup-pill')?.getBoundingClientRect();
  // A pill the loop has cut short (--sheet-pill) keeps its full width on record: the cut one would undo the cut, frame after frame.
  if (pill?.width) { if (!label!.style.getPropertyValue('--sheet-pill')) bridge.labelW = pill.width; bridge.labelH = Math.max(pill.height, label!.getBoundingClientRect().top - pill.top); }
  bridge.invalidate?.();
}

type Props = Omit<DestinationDetailsProps, 'collapsed' | 'preview'> & {
  /** The route screen: the card there stays the floating one. */
  routeScreen?: boolean;
  bridge: PopupBridge;
  /** Move focus into the card on open and give it back on close. False for a card the app opened by itself (Follow view) or for a room opened
   *  by the keyboard route flow, which has its own focus target (the route summary, a11y/KeyboardNav.tsx). */
  takeFocus: boolean;
  /** Follow view: this room is the route destination, so the compact label and the approach growth apply. */
  destinationLabel: boolean;
  /** D039: a route is in progress and the card is not opened. The compact label then stays as a chip the visitor can press to open the card. */
  /** The route is paused, and whether the route bar is being dragged: see popupBridge.ts `paused`. */
  paused?: boolean;
  scrubbing?: boolean;
  minimized?: boolean;
  onExpand?: () => void;
  reducedMotion: boolean;
  /** False when voice is off in the CMS (settings.voiceEnabled): the card then has no Listen button. */
  voiceAllowed?: boolean;
  /** Card speech store and commands (cardSpeech.ts): Listen / Pause, the word highlight and tap-to-seek. Passed through to the card. */
  speech?: CardSpeechController;
  /** Passed through to the card: the route to this room is complete. */
  arrived?: boolean;
  /** Passed through to the card: the lift or escalator question (D167). */
  choice?: import('./WayChoice').WayChoiceProps;
  /** Changes when something that limits the card's room appears or goes (route strips); the layout is measured again. */
  layoutKey?: string;
};

export function RoomPopup({ bridge, takeFocus, destinationLabel, minimized = false, paused = false, scrubbing = false, onExpand, reducedMotion, layoutKey = '', routeScreen = false, ...details }: Props) {
  const sheet = useNarrowSheet() && !routeScreen;
  const { room, floor, language, onClose } = details;
  const shell = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const plate = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const tail = useRef<HTMLSpanElement>(null);
  const label = useRef<HTMLDivElement>(null);
  const rtl = language === 'ar';
  const [tight, setTight] = useState(false);
  const closeRef = useRef(onClose); closeRef.current = onClose;

  // Publish elements and target. Cleared on unmount so the loop hides the pop-up at once.
  useLayoutEffect(() => {
    bridge.shell = shell.current; bridge.card = card.current; bridge.plate = plate.current; bridge.content = content.current; bridge.tail = tail.current; bridge.labelShell = label.current;
    bridge.targetId = room.id; bridge.growthId = destinationLabel ? room.id : null; bridge.minimized = minimized; bridge.sheet = sheet; bridge.rtl = rtl; bridge.reducedMotion = reducedMotion;
    bridge.baseH = 0; bridge.state.seeded = false; bridge.state.side = null; bridge.state.fullSide = null; bridge.state.fullKey = null;
    bridge.invalidate?.();
    return () => {
      bridge.shell = null; bridge.card = null; bridge.plate = null; bridge.content = null; bridge.tail = null; bridge.labelShell = null; bridge.targetId = null; bridge.growthId = null; bridge.sheet = false;
      Object.assign(bridge.state, { held: 0, cardVisible: false, labelVisible: false, live: false, seeded: false, side: null, fullSide: null, fullKey: null, targetId: null });
      bridge.invalidate?.();
    };
  }, [bridge, room.id, destinationLabel, minimized, rtl, reducedMotion, sheet]);
  // A card shrunk to its label stays mounted: a video in it must not play on unseen.
  useEffect(() => { if (minimized || tight) pauseCardMedia(); }, [minimized, tight]);
  // The label may have just appeared or gone with `tight`: the loop is given the element without starting the pop-up over.
  useLayoutEffect(() => {
    bridge.tight = tight; bridge.labelShell = label.current; bridge.state.labelVisible = false; bridge.invalidate?.();
    return () => { bridge.tight = false; };
  }, [bridge, tight, sheet]);

  // A drag of the route bar takes the card back to what the arrow says; a pause lets it finish opening.
  useLayoutEffect(() => {
    bridge.paused = paused && !scrubbing; if (scrubbing) bridge.state.held = 0;
    bridge.invalidate?.();
  }, [bridge, paused, scrubbing]);

  // Without the WebGL map (fallback drawing, or the canvas has not started) nothing positions the card. After a moment it docks to the
  // inline-end side of the workspace like the old side panel, so it is never lost; the render loop undocks it as soon as it places it.
  useEffect(() => {
    const timer = window.setTimeout(() => { if (!bridge.state.seeded && !bridge.sheet) shell.current?.setAttribute('data-docked', ''); }, 1200);
    return () => window.clearTimeout(timer);
  }, [bridge, room.id]);

  // Measure the workspace (bounds, canvas offset) and the card (size) on resize only; the loop reads the cached numbers.
  useLayoutEffect(() => {
    const workspace = shell.current?.parentElement; const cardEl = card.current;
    if (!workspace || !cardEl) return;
    if (sheet) {
      const run = () => measureSheet(bridge, workspace, shell.current!, cardEl, label.current);
      label.current?.style.removeProperty('--sheet-pill');
      run();
      const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(run);
      for (const item of [workspace, cardEl]) observer?.observe(item);
      // The pill too, while it is whole: its width changes after the first measure (a font arriving), and a stale width lets it run off the screen.
      const pill = label.current?.querySelector('.room-popup-pill');
      const pillWatch = !pill || typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => { if (!label.current?.style.getPropertyValue('--sheet-pill')) run(); });
      if (pill) pillWatch?.observe(pill);
      shell.current?.removeAttribute('data-docked');
      return () => {
        observer?.disconnect(); pillWatch?.disconnect();
        workspace.style.removeProperty('--sheet-room'); workspace.style.removeProperty('--sheet-map'); workspace.style.removeProperty('--sheet-free'); shell.current?.removeAttribute('data-tall');
      };
    }
    const measure = () => {
      const space = workspace.getBoundingClientRect();
      // D042: the card is sized to the screen (not to the 4K step), so its default content shows whole and it takes at most a quarter of the width.
      workspace.style.setProperty('--rp-fit', String(fitZoom(window.innerWidth, window.innerHeight)));
      const canvas = workspace.querySelector('[data-testid="floor-map"]')?.getBoundingClientRect();
      // The directory's tab sits on the workspace edge on the inline-start side, so that side keeps 48 px clear.
      // While a route is shown, the route card (in Low reach the caption strip and the bar) stays uncovered: the card's room ends above it.
      const strips = [...workspace.querySelectorAll('.route-card,.route-captions,.route-scrubber')].map(strip => strip.getBoundingClientRect().top - space.top);
      const start = 48;
      // The search bar, the bottom row, the edge controls and the open panel: the card is placed off them. The bar and Low reach stand outside the workspace.
      const rects = (selector: string) => [...document.querySelectorAll(selector)].filter(item => item.checkVisibility?.({ visibilityProperty: true }) !== false)
        .map(item => item.getBoundingClientRect()).filter(r => r.width > 1 && r.height > 1).map(r => ({ left: r.left - space.left, top: r.top - space.top, right: r.right - space.left, bottom: r.bottom - space.top }));
      const bar = rects('.search-bar'); const row = rects('.route-card,.quick-places,.quick-choices,.map-floor-switch,.qa-button,.wc-button>button,.lr-toggle'); const zoom = rects('.map-control-stack');
      bridge.avoid = [...bar, ...row, ...zoom, ...rects('.search-layer[data-open] .place-panel')];
      // Too wide to stand beside the accessibility and Low reach boxes (a narrow screen with large text): the card's room ends above them, so they never cover "Go there".
      const corner = rects('.qa-button,.wc-button>button,.lr-toggle');
      const beside = space.width - Math.max(0, ...corner.map(r => rtl ? space.width - r.left : r.right));
      // (On a narrow screen any card does: placed wherever it fits, it cannot stay beside them.)
      const floor = cardEl.offsetWidth > beside || cardEl.offsetWidth * 2.5 >= space.width ? corner.map(r => r.top) : [];
      bridge.bounds = { left: rtl ? 0 : start, top: 0, right: space.width - (rtl ? start : 0), bottom: Math.min(space.height, ...strips, ...floor) };
      // Where a card that no side of its block can hold (the block is off screen) is clamped: between the bar and the bottom row, beside the zoom buttons.
      const { left, top, right, bottom } = bridge.bounds;
      bridge.clear = {
        left: rtl ? Math.max(left, ...zoom.map(r => r.right)) : left, right: rtl ? right : Math.min(right, ...zoom.map(r => r.left)),
        top: Math.max(top, ...bar.map(r => r.bottom)), bottom: Math.min(bottom, ...row.map(r => r.top)),
      };
      bridge.canvasLeft = canvas ? canvas.left - space.left : 0; bridge.canvasTop = canvas ? canvas.top - space.top : 0;
      // Above a route card the card gets exactly the free height, and only the label when the whole card needs more. (Not for the docked fallback, which has no label.)
      const free = bridge.bounds.bottom - bridge.bounds.top - 2 * POPUP.margin;
      const maxHeight = strips.length ? Math.max(0, free) : Math.max(240, free);
      shell.current?.style.setProperty('--popup-max-h', `${maxHeight}px`);
      // Nothing is tight where nothing is laid out (no height to measure): the chip and the card then behave as without a route card.
      const least = space.height > 0 && strips.length && !shell.current?.hasAttribute('data-docked') ? leastHeight(cardEl) : 0;
      setTight(least > 0 && least > free);
      bridge.cardW = cardEl.offsetWidth || bridge.cardW; bridge.cardH = cardEl.offsetHeight || bridge.cardH;
      bridge.baseH = closedHeight(cardEl) || bridge.cardH;
      bridge.unit = (cardEl.offsetWidth || POPUP.cardW) / POPUP.cardW;
      // How far the pill reaches above its anchor (its own height and the zoomed gap under it), as drawn.
      const pill = label.current?.querySelector('.room-popup-pill')?.getBoundingClientRect();
      if (pill?.width) { bridge.labelW = pill.width; bridge.labelH = Math.max(pill.height, label.current!.getBoundingClientRect().top - pill.top); }
      bridge.invalidate?.();
    };
    const run = () => { bridge.measurePending = false; measure(); };
    // The route card grows when its floors have loaded, and the room for the pop-up ends above it.
    const watched = () => [workspace, cardEl, ...workspace.querySelectorAll('.route-card')];
    // Reading sizes right after the click forces a full layout inside the click task (about 20 ms at 3x CPU, D038). With a ResizeObserver the
    // first measurement runs after the frame's layout instead, where the sizes are already computed; the loop waits for it (measurePending).
    // Only for the card a visitor just opened (takeFocus): a follow-view card that mounts with a floor change measures at once, as before.
    if (typeof ResizeObserver === 'undefined' || !takeFocusRef.current) {
      run();
      if (typeof ResizeObserver === 'undefined') return;
      const watcher = new ResizeObserver(run);
      for (const item of watched()) watcher.observe(item);
      return () => watcher.disconnect();
    }
    bridge.measurePending = true;
    const observer = new ResizeObserver(run);
    for (const item of watched()) observer.observe(item);
    // A layout-key change with an unchanged size fires no observation, so ask for one more measurement in the next frame.
    const frame = window.requestAnimationFrame(run);
    return () => { observer.disconnect(); window.cancelAnimationFrame(frame); bridge.measurePending = false; };
  }, [bridge, room.id, rtl, layoutKey, destinationLabel, minimized, tight, sheet]);

  // Focus: into the card when the visitor opened it, back to where they were when it closes. Decided when the room opens: a later change
  // (Go here sets the destination) must not pull focus away from the control the visitor is using.
  const takeFocusRef = useRef(takeFocus); takeFocusRef.current = takeFocus;
  useEffect(() => {
    if (!takeFocusRef.current) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const aside = card.current?.querySelector<HTMLElement>('aside');
    // Next frame: focus() forces a full layout, which would sit inside the tap that selects the room (D038).
    const frame = window.requestAnimationFrame(() => { if (aside) { aside.tabIndex = -1; aside.focus({ preventScroll: true }); } });
    const id = room.id;
    return () => {
      window.cancelAnimationFrame(frame);
      const active = document.activeElement;
      if (active && active !== document.body && !card.current?.contains(active)) return; // focus already moved on by the visitor
      const back = opener && opener.isConnected && !card.current?.contains(opener) ? opener : [...document.querySelectorAll<HTMLElement>('[data-room-id]')].find(item => item.dataset.roomId === id);
      // A tile in the panel that has closed since cannot take the focus: the search field that opens the panel does.
      (back && back.checkVisibility?.({ visibilityProperty: true }) === false ? document.querySelector<HTMLElement>('[data-testid="search-open"]') : back)?.focus({ preventScroll: true });
    };
  }, [room.id]);

  // Escape closes, unless a dialog (sign language, quick actions, transition choice) is open or another handler already used the key.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('[role="dialog"]')) return;
      closeRef.current?.();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return <>
    <div ref={shell} className="room-popup" data-sheet={sheet ? '' : undefined} data-side="above" data-reduced={reducedMotion ? '' : undefined} dir={rtl ? 'rtl' : 'ltr'}>
      <div ref={card} className="room-popup-card">
        <div ref={plate} className="room-popup-plate" style={{ opacity: 0 }}><RoomPopupCard {...details} sheet={sheet} bodyRef={content} /></div>
      </div>
      <span ref={tail} className="room-popup-tail" aria-hidden="true" style={{ opacity: 0 }} />
    </div>
    {(destinationLabel || minimized || tight || sheet) && <div ref={label} className="room-popup-label" dir={rtl ? 'rtl' : 'ltr'} aria-hidden={minimized && !tight && !sheet ? undefined : 'true'} style={{ visibility: 'hidden', opacity: 0 }}>
      {minimized && !tight && !sheet
        ? <button type="button" className="room-popup-pill" data-testid="room-popup-chip" aria-label={`${roomName(room, language)}, ${room.code}. ${t(language, 'popupExpand')}`} onClick={onExpand}><span className="rp-badge">{floorBadge(floor.level)}</span><strong>{roomName(room, language)}</strong><bdi>{room.code}</bdi></button>
        : <div className="room-popup-pill"><span className="rp-badge">{floorBadge(floor.level)}</span><strong>{roomName(room, language)}</strong><bdi>{room.code}</bdi></div>}
    </div>}
  </>;
}
