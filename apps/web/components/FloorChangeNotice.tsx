'use client';
// Owns: the floor-change notice (D049): a dark translucent overlay over the whole page with a big "Going to <floor>", a smaller hint and an
// arrow pointing down at the route bar. The title is centred over the map; the hint and the arrow sit just above the caption box (or the bar when
// there is no caption), centred on the route dock, found by measuring the DOM once on mount. It lasts FLOOR_NOTICE_MS (longer while `busy`, at most FLOOR_NOTICE_MAX_MS), then fades out; a tap anywhere or any key ends it early. It renders no
// live region (WayfindingApp announces the change in its own live-status region, so focus is never moved) and never takes focus.
// A tap is one gesture: the notice ends at pointer-down (playback continues, the fade starts) but stays the tap's target until its click has been taken, so the click is never
// delivered to the map under the finger (it would select the block there and open its card instead of the destination's, D063). A finger held past the fade keeps it mounted too. Only the tap that ends the notice is held; a press during the fade is not.
// Does not own: pausing or resuming playback, the once-per-change rule, or lifting the route bar above the overlay (WayfindingApp and kiosk.css do that through onContinue and data-floor-notice).
// Reduced motion: the overlay appears and disappears without a fade (data-reduced).
// Tests: tests/integration/floor-change-notice.test.tsx, tests/integration/transition-keeps-destination.test.tsx
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowDown } from 'lucide-react';
import type { Language } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';

export const FLOOR_NOTICE_MS = 4000;
/** While the voice still says the notice, the notice stays for it, this long at most. */
export const FLOOR_NOTICE_MAX_MS = 12_000;
const BUSY_CHECK_MS = 100;
/** Length of the fade-out; must match --notice-fade in app/kiosk.css. */
export const FLOOR_NOTICE_FADE_MS = 250;
/** After the finger lifts, how long the notice waits for the click of that tap (it follows pointer-up at once; this only bounds a tap that sends none). */
export const FLOOR_NOTICE_CLICK_GRACE_MS = 400;
const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock']);

export function FloorChangeNotice({ floorName, language, rtl, reducedMotion, onContinue, onGone, busy }: {
  floorName: string; language: Language; rtl: boolean; reducedMotion: boolean;
  /** Called once when the notice ends: playback continues while the overlay fades. `byVisitor`: a tap or a key ended it, not the timer. */
  onContinue: (byVisitor: boolean) => void;
  /** Called once the fade is over: the parent unmounts the notice. */
  onGone: () => void;
  /** The voice still has this notice to say. */
  busy?: () => boolean;
}) {
  const [closing, setClosing] = useState(false);
  const [pointer, setPointer] = useState<CSSProperties | undefined>(undefined);
  const [held, setHeld] = useState(false);
  const closed = useRef(false); const faded = useRef(false); const gesture = useRef(false); const graceTimer = useRef<number | null>(null);
  const callbacks = useRef({ onContinue, onGone }); callbacks.current = { onContinue, onGone };
  const end = useRef((_byVisitor: boolean) => {});
  // The notice goes once it has faded and no tap of it is still in progress.
  const busyRef = useRef(busy); busyRef.current = busy;
  const finish = useRef(() => {});
  finish.current = () => { if (faded.current && !gesture.current) callbacks.current.onGone(); };
  end.current = (byVisitor: boolean) => {
    if (closed.current) return;
    closed.current = true; setClosing(true); callbacks.current.onContinue(byVisitor);
    window.setTimeout(() => { faded.current = true; finish.current(); }, reducedMotion ? 0 : FLOOR_NOTICE_FADE_MS);
  };
  const release = () => {
    if (graceTimer.current !== null) { window.clearTimeout(graceTimer.current); graceTimer.current = null; }
    if (!gesture.current) return;
    gesture.current = false; setHeld(false); finish.current();
  };
  // Anchor the hint and the arrow to the route bar: horizontally on the centre of the dock, vertically a --notice-gap above its first box.
  useLayoutEffect(() => {
    const dock = document.querySelector('.route-dock .route-captions, .route-dock .route-scrubber') ?? document.querySelector('.route-scrubber');
    const bar = document.querySelector('.route-scrubber');
    if (!dock || !bar) return;
    const top = dock.getBoundingClientRect(), centre = bar.getBoundingClientRect();
    setPointer({ left: centre.left + centre.width / 2, bottom: window.innerHeight - top.top });
  }, []);
  useEffect(() => {
    let shown = FLOOR_NOTICE_MS; let timer = 0;
    const due = () => {
      if (shown < FLOOR_NOTICE_MAX_MS && busyRef.current?.()) { shown += BUSY_CHECK_MS; timer = window.setTimeout(due, BUSY_CHECK_MS); } else end.current(false);
    };
    timer = window.setTimeout(due, FLOOR_NOTICE_MS);
    // Enter and Space on a Pause / Continue button (data-playback-key) are that button's: it continues playback itself, and ending here too would make the press pause again.
    const onKey = (event: KeyboardEvent) => {
      if (MODIFIER_KEYS.has(event.key) || ((event.key === 'Enter' || event.key === ' ') && (event.target as Element | null)?.closest?.('[data-playback-key]'))) return;
      end.current(true);
    };
    window.addEventListener('keydown', onKey, true);
    return () => { window.clearTimeout(timer); if (graceTimer.current !== null) window.clearTimeout(graceTimer.current); window.removeEventListener('keydown', onKey, true); };
  }, []);
  return <div className={`floor-notice${closing ? ' is-closing' : ''}${held ? ' is-held' : ''}`} data-testid="floor-notice" data-reduced={reducedMotion ? 'true' : undefined} dir={rtl ? 'rtl' : 'ltr'} lang={language} aria-hidden="true"
    onPointerDown={event => { event.preventDefault(); event.stopPropagation(); if (!closed.current) { gesture.current = true; setHeld(true); } end.current(true); }}
    onPointerUp={() => { if (gesture.current && graceTimer.current === null) graceTimer.current = window.setTimeout(release, FLOOR_NOTICE_CLICK_GRACE_MS); }}
    onPointerCancel={release}
    onClick={event => { event.preventDefault(); event.stopPropagation(); release(); }}>
    <div className="floor-notice-body">
      <p className="floor-notice-title" data-testid="floor-notice-title">{t(language, 'floorNoticeGoing')} {floorName}</p>
    </div>
    <div className="floor-notice-pointer" data-testid="floor-notice-pointer" style={pointer}>
      <p className="floor-notice-hint" data-testid="floor-notice-hint">{t(language, 'floorNoticeHint')}</p>
      <ArrowDown className="floor-notice-arrow" aria-hidden="true" focusable="false" />
    </div>
  </div>;
}
