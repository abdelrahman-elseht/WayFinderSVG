'use client';
// Owns: the four quick buttons: one touch starts the way to the nearest men's or women's toilet or prayer room. A kind with no listed room is not shown.
// The narrow screen's bar (D-academy-6) makes one button of each pair (toilets, prayer rooms); its two choices open above the bar, which stays.
// When the shown floor has none, the same bar asks first (the sentence, one or two choices and a close button); where focus goes when it opens.
// Does not own: which rooms they are (lib/quick-places.ts), picking the nearest and drawing the route (lib/nearest-place.ts, WayfindingApp.tsx).
// Tests: tests/integration/quick-narrow.test.tsx, quick-shown-floor.test.tsx
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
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

const Icon = ({ kind }: { kind: QuickKind }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={QUICK_ICON_PATHS[kind]} /></svg>;

type Pair = 'toilets' | 'prayer';
const PAIRS: readonly { pair: Pair; kinds: readonly QuickKind[] }[] = [{ pair: 'toilets', kinds: ['toilet-men', 'toilet-women'] }, { pair: 'prayer', kinds: ['prayer-men', 'prayer-women'] }];
const PAIR_TEXT = {
  en: { toilets: { name: 'Toilets', ask: 'Which toilets?' }, prayer: { name: 'Prayer room', ask: 'Which prayer room?' }, men: 'Men', women: 'Women' },
  ar: { toilets: { name: 'الحمام', ask: 'أي حمام؟' }, prayer: { name: 'المصلى', ask: 'أي مصلى؟' }, men: 'رجال', women: 'سيدات' },
} as const;

export function QuickPlaces({ language, available, onChoose, ask, onSpeak, bar = false }: { /** The narrow screen's bar: one button per pair, its two choices above it. */ bar?: boolean; /** Reads out the choices as they open. */ onSpeak?: (words: string) => void; language: Language; available: ReadonlySet<QuickKind>; onChoose: (kind: QuickKind, press: { detail: number }) => void; ask?: QuickAsk | null }) {
  const x = PAIR_TEXT[language];
  const [asking, setAsking] = useState<Pair | null>(null);
  const root = useRef<HTMLDivElement>(null); const popup = useRef<HTMLDivElement>(null); const returnTo = useRef<Pair | null>(null);
  const popupId = useId(); const askId = useId();
  const kinds = QUICK_KINDS.filter(kind => available.has(kind));
  const pairs = PAIRS.map(item => ({ ...item, kinds: item.kinds.filter(kind => available.has(kind)) })).filter(item => item.kinds.length);
  const opened = bar && !ask ? pairs.find(item => item.pair === asking && item.kinds.length > 1) : undefined;
  const open = !!opened;
  // The two choices stand over their own button, kept inside the bar's width.
  useLayoutEffect(() => {
    const panel = popup.current; const button = root.current?.querySelector<HTMLElement>(`[data-pair="${asking}"]`);
    if (!open || !panel || !button || !root.current) return;
    panel.style.left = `${Math.max(0, Math.min(root.current.clientWidth - panel.offsetWidth, button.offsetLeft + (button.offsetWidth - panel.offsetWidth) / 2))}px`;
  }, [open, asking, language]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setAsking(null); };
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  }, [open]);
  // Focus follows the choices in, and goes back to their button when the visitor steps out.
  useEffect(() => {
    if (asking) root.current?.querySelector<HTMLElement>('[data-quick-type]')?.focus();
    else if (returnTo.current) { root.current?.querySelector<HTMLElement>(`[data-pair="${returnTo.current}"]`)?.focus(); returnTo.current = null; }
  }, [asking]);
  if (ask) return <Question language={language} ask={ask} />;
  if (!kinds.length) return null;
  const back = () => { returnTo.current = asking; setAsking(null); };
  const choose = (kind: QuickKind, press: { detail: number }) => { setAsking(null); onChoose(kind, press); };
  const one = (kind: QuickKind) => <button key={kind} type="button" className="quick-button" data-quick={kind} data-testid={`quick-${kind}`} onClick={event => choose(kind, event)}><Icon kind={kind} /><span>{t(language, LABEL[kind])}</span></button>;
  return <div ref={root} className="quick-places" role="group" aria-label={t(language, 'quickPlaces')} dir={getDirection(language)} data-bar={bar ? '' : undefined} data-cols={bar ? pairs.length : undefined} data-testid="quick-places" onKeyDown={event => { if (open && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); back(); } }}>
    {opened && <div ref={popup} id={popupId} className="quick-choices" role="group" aria-labelledby={askId} data-testid="quick-choices"><span id={askId} className="sr-only">{x[opened.pair].ask}</span>
      {opened.kinds.map(kind => <button key={kind} type="button" className="quick-button" data-quick-type={kind} data-testid={`quick-type-${kind}`} onClick={event => choose(kind, event)}><Icon kind={kind} /><span>{kind.endsWith('-women') ? x.women : x.men}</span></button>)}
    </div>}
    {!bar ? kinds.map(one) : pairs.map(({ pair, kinds: listed }) => listed.length === 1 ? one(listed[0]) : <button key={pair} type="button" className="quick-button" data-pair={pair} data-kinds={listed.join(' ')} data-testid={`quick-${pair}`} aria-haspopup aria-expanded={asking === pair} aria-controls={open && asking === pair ? popupId : undefined} onClick={() => {
      if (asking === pair) { back(); return; }
      setAsking(pair);
      onSpeak?.(`${x[pair].ask} ${x.men}، ${x.women}`);
    }}><Icon kind={listed[0]} /><span>{x[pair].name}</span></button>)}
  </div>;
}
