'use client';
// Owns: the four quick buttons: one touch starts the way to the nearest men's or women's toilet or prayer room. A kind with no listed room is not shown.
// When the shown floor has none, the same bar asks first (the sentence, one or two choices and a close button); where focus goes when it opens.
// Does not own: which rooms they are (lib/quick-places.ts), picking the nearest and drawing the route (lib/nearest-place.ts, WayfindingApp.tsx).
// Tests: tests/integration/quick-places.test.tsx, quick-shown-floor.test.tsx
import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import type { Language } from '@wayfinding/map-engine';
import { getDirection, t } from '@wayfinding/i18n';
import { QUICK_ICON_PATHS } from '../../lib/quick-icons';
import { QUICK_KINDS, type QuickKind } from '../../lib/quick-places';
import './quick.css';

const LABEL = { 'toilet-men': 'quickMen', 'toilet-women': 'quickWomen', 'prayer-men': 'quickPrayerMen', 'prayer-women': 'quickPrayerWomen' } as const;

/** The question shown in place of the buttons: what the shown floor lacks and where to go instead. */
export type QuickAsk = {
  sentence: string; choices: { id: string; label: string }[]; /** Opened with the keyboard: the first choice takes the focus. */ keyboard: boolean;
  onPick: (id: string) => void; onClose: (press: { detail: number }) => void;
};

function Question({ language, ask }: { language: Language; ask: QuickAsk }) {
  const label = useId(); const first = useRef<HTMLButtonElement>(null);
  // The bar is mounted twice (wide and phone layouts); focus() does nothing on the hidden one, and the second never takes it from the first.
  useEffect(() => { if (ask.keyboard && !document.activeElement?.closest('.quick-question')) first.current?.focus({ preventScroll: true }); }, [ask.keyboard]);
  return <div className="quick-places quick-question" role="group" aria-labelledby={label} dir={getDirection(language)} data-testid="quick-ask">
    <p id={label} data-testid="quick-ask-sentence">{ask.sentence}</p>
    <button type="button" className="quick-ask-close" aria-label={t(language, 'quickAskClose')} data-testid="quick-ask-close" onClick={ask.onClose}><X size={24} aria-hidden="true" /></button>
    <div className="quick-ask-choices">{ask.choices.map((choice, at) => <button key={choice.id} ref={at ? undefined : first} type="button" className="quick-button" data-quiet={at ? '' : undefined} data-testid={`quick-ask-choice-${at}`} onClick={() => ask.onPick(choice.id)}>{choice.label}</button>)}</div>
  </div>;
}

export function QuickPlaces({ language, available, onChoose, ask }: { language: Language; available: ReadonlySet<QuickKind>; onChoose: (kind: QuickKind, press: { detail: number }) => void; ask?: QuickAsk | null }) {
  if (ask) return <Question language={language} ask={ask} />;
  const kinds = QUICK_KINDS.filter(kind => available.has(kind));
  if (!kinds.length) return null;
  return <div className="quick-places" role="group" aria-label={t(language, 'quickPlaces')} dir={getDirection(language)} data-testid="quick-places">
    {kinds.map(kind => <button key={kind} type="button" className="quick-button" data-quick={kind} data-testid={`quick-${kind}`} onClick={event => onChoose(kind, event)}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={QUICK_ICON_PATHS[kind]} /></svg>
      <span>{t(language, LABEL[kind])}</span></button>)}
  </div>;
}
