'use client';
// Owns: the Low reach strip shell (D036, D167): the one view shown (find a place, its card, the way, move the map, offers), the row of controls under
// it (the slots the fixed Full screen and accessibility buttons are placed over by CSS, Start over, sound, move the map, the floors) and where the
// keyboard goes when the view changes under it.
// Does not own: the views' contents (passed in by WayfindingApp) or any state; nothing here does routing.
// Tests: tests/integration/low-reach.test.tsx
import { useEffect, useRef, type ReactNode } from 'react';
import { Move, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { Language } from '@wayfinding/map-engine';
import { getDirection, t } from '@wayfinding/i18n';
import { SignLabel } from '../a11y/AltText';
import './low-reach.css';

export type LowReachView = 'find' | 'place' | 'way' | 'move' | 'offers';

/** Where the keyboard goes when a view takes the place of another: the first of these that is there. */
function focusTarget(view: LowReachView, from: LowReachView, last: string | null): string[] {
  if (view === 'way') return ['[data-testid="route-toggle"]', '[data-testid="route-end"]'];
  if (view === 'move' || view === 'offers') return ['[data-testid="lr-back"]'];
  if (view !== 'find') return []; // the card takes the focus itself
  return [...(from === 'move' ? ['[data-testid="lr-move"]'] : from === 'offers' ? ['[data-testid="quick-offers"]'] : last ? [`[data-room-id="${last}"]`] : []), '[data-testid="lr-search"]'];
}

export function LowReachStrip({ language, view, selectedId, muted, onMute, onStartOver, onMove, floors, children }: {
  language: Language; view: LowReachView; /** The place whose card is open, to return to its row. */ selectedId: string | null;
  muted: boolean; onMute: () => void; /** `detail` is 0 when the keyboard or a screen reader pressed. */ onStartOver: (press: { detail: number }) => void;
  /** Absent in the views without the button. */ onMove?: () => void; /** The floor buttons, in the views where the floor may change. */ floors?: ReactNode;
  children: ReactNode;
}) {
  const strip = useRef<HTMLElement>(null); const shown = useRef(view); const last = useRef<string | null>(null); const held = useRef(false);
  if (selectedId) last.current = selectedId;
  // Whether the keyboard is in the strip is noted while it still is: the control pressed may be gone by the time the next view stands.
  held.current = !!strip.current?.contains(document.activeElement) || held.current && document.activeElement === document.body;
  useEffect(() => {
    const from = shown.current; shown.current = view;
    if (from === view) return;
    const active = document.activeElement;
    if (!(active === document.body && held.current) && !strip.current?.contains(active)) return;
    const target = focusTarget(view, from, last.current).map(selector => strip.current?.querySelector<HTMLElement>(selector)).find(Boolean);
    target?.focus({ preventScroll: true });
  }, [view]);
  const tile = (testId: string, Icon: typeof Move, words: string, onClick: (press: { detail: number }) => void, more: { 'aria-pressed'?: boolean; 'aria-label'?: string } = {}) =>
    <button type="button" className="lr-tile" data-testid={testId} onClick={onClick} {...more}><Icon className="lr-icon" aria-hidden="true" /><span><SignLabel text={words} language={language} /></span></button>;
  return <section ref={strip} className="lr-strip" data-testid="low-reach-strip" data-view={view} aria-label={t(language, 'lrStrip')} dir={getDirection(language)}
    onFocus={() => { held.current = true; }}>
    <div className="lr-view">{children}</div>
    <div className="lr-foot">
      {/* The Full screen and accessibility buttons are kept where they are in the page and placed over these two by CSS. */}
      <span className="lr-slot" aria-hidden="true" /><span className="lr-slot" aria-hidden="true" />
      {tile('lr-start-over', RotateCcw, t(language, 'lrStartOver'), onStartOver)}
      {tile('lr-mute', muted ? VolumeX : Volume2, t(language, muted ? 'unmuteAudio' : 'muteAudio'), onMute)}
      {(onMove || floors) && <div className="lr-foot-end">
        {onMove && tile('lr-move', Move, t(language, 'lrMove'), onMove)}
        {floors}
      </div>}
    </div>
  </section>;
}
