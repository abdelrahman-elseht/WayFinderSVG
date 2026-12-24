'use client';
// Owns: the room pop-up's DOM (D034, D035): a card holding RoomPopupCard, a pointer tail, and the brand-blue label pill used by Follow view.
// It measures its workspace and card on resize, publishes target and layout to the shared bridge, and manages focus (into the card on open,
// back to the opener on close) and Escape. Position, scale and opacity are written by the render loop (../map-render/RoomPopupDriver.tsx),
// never by React, so nothing here re-renders per frame.
// Above a route card the whole card must fit, or only the label is shown: never a cut card.
// Does not own: the card content (RoomPopupCard.tsx), placement maths (popupModel.ts), selection state (../WayfindingApp.tsx).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { DestinationDetailsProps } from '../DestinationDetails';
import { t } from '@wayfinding/i18n';
import { RoomPopupCard } from './RoomPopupCard';
import { POPUP, fitZoom, floorBadge } from './popupModel';
import { pauseCardMedia } from './media-playback';
import type { PopupBridge } from './popupBridge';
import type { CardSpeechController } from './cardSpeech';
import { roomName } from '../../lib/display-name';
import './room-popup.css';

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

type Props = Omit<DestinationDetailsProps, 'collapsed' | 'preview'> & {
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

export function RoomPopup({ bridge, takeFocus, destinationLabel, minimized = false, paused = false, scrubbing = false, onExpand, reducedMotion, layoutKey = '', ...details }: Props) {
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
    bridge.targetId = room.id; bridge.growthId = destinationLabel ? room.id : null; bridge.minimized = minimized; bridge.rtl = rtl; bridge.reducedMotion = reducedMotion;
    bridge.baseH = 0; bridge.state.seeded = false; bridge.state.side = null; bridge.state.fullSide = null; bridge.state.fullKey = null;
    bridge.invalidate?.();
    return () => {
      bridge.shell = null; bridge.card = null; bridge.plate = null; bridge.content = null; bridge.tail = null; bridge.labelShell = null; bridge.targetId = null; bridge.growthId = null;
      Object.assign(bridge.state, { held: 0, cardVisible: false, labelVisible: false, live: false, seeded: false, side: null, fullSide: null, fullKey: null, targetId: null });
      bridge.invalidate?.();
    };
  }, [bridge, room.id, destinationLabel, minimized, rtl, reducedMotion]);
  // A card shrunk to its label stays mounted: a video in it must not play on unseen.
  useEffect(() => { if (minimized || tight) pauseCardMedia(); }, [minimized, tight]);
  // The label may have just appeared or gone with `tight`: the loop is given the element without starting the pop-up over.
  useLayoutEffect(() => {
    bridge.tight = tight; bridge.labelShell = label.current; bridge.state.labelVisible = false; bridge.invalidate?.();
    return () => { bridge.tight = false; };
  }, [bridge, tight]);

  // A drag of the route bar takes the card back to what the arrow says; a pause lets it finish opening.
  useLayoutEffect(() => {
    bridge.paused = paused && !scrubbing; if (scrubbing) bridge.state.held = 0;
    bridge.invalidate?.();
  }, [bridge, paused, scrubbing]);

  // Without the WebGL map (fallback drawing, or the canvas has not started) nothing positions the card. After a moment it docks to the
  // inline-end side of the workspace like the old side panel, so it is never lost; the render loop undocks it as soon as it places it.
  useEffect(() => {
    const timer = window.setTimeout(() => { if (!bridge.state.seeded) shell.current?.setAttribute('data-docked', ''); }, 1200);
    return () => window.clearTimeout(timer);
  }, [bridge, room.id]);

  // Measure the workspace (bounds, canvas offset) and the card (size) on resize only; the loop reads the cached numbers.
  useLayoutEffect(() => {
    const workspace = shell.current?.parentElement; const cardEl = card.current;
    if (!workspace || !cardEl) return;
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
  }, [bridge, room.id, rtl, layoutKey, destinationLabel, minimized, tight]);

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
    <div ref={shell} className="room-popup" data-side="above" data-reduced={reducedMotion ? '' : undefined} dir={rtl ? 'rtl' : 'ltr'}>
      <div ref={card} className="room-popup-card">
        <div ref={plate} className="room-popup-plate" style={{ opacity: 0 }}><RoomPopupCard {...details} bodyRef={content} /></div>
      </div>
      <span ref={tail} className="room-popup-tail" aria-hidden="true" style={{ opacity: 0 }} />
    </div>
    {(destinationLabel || minimized || tight) && <div ref={label} className="room-popup-label" dir={rtl ? 'rtl' : 'ltr'} aria-hidden={minimized && !tight ? undefined : 'true'} style={{ visibility: 'hidden', opacity: 0 }}>
      {minimized && !tight
        ? <button type="button" className="room-popup-pill" data-testid="room-popup-chip" aria-label={`${roomName(room, language)}, ${room.code}. ${t(language, 'popupExpand')}`} onClick={onExpand}><span className="rp-badge">{floorBadge(floor.level)}</span><strong>{roomName(room, language)}</strong><bdi>{room.code}</bdi></button>
        : <div className="room-popup-pill"><span className="rp-badge">{floorBadge(floor.level)}</span><strong>{roomName(room, language)}</strong><bdi>{room.code}</bdi></div>}
    </div>}
  </>;
}
