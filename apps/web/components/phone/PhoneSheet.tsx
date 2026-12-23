'use client';
// Owns: the bottom sheet of the phone page (T302): one thing at a time, within reach of a thumb: where you are and the search button, the search (PhoneSearch.tsx, which takes the whole screen below the header), the offers, a place's card, or the
// current step in large type with Back and Next. Outside search the map above it takes the rest of the screen and is never covered.
// Does not own: any state of the route or the search (WayfindingApp passes it), the card's content (../room-popup), the saved route (../../lib/saved-route.ts) or the ad (PhoneAd.tsx).
// Tests: tests/e2e/phone-qr.qa.spec.ts, tests/integration/phone-search.test.tsx
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, ArrowUpRight, Check, Layers, ListOrdered, MapPin, Navigation, Search, Tag, Volume2, X, type LucideIcon } from 'lucide-react';
import type { Language } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import type { RouteStep } from '../../lib/route-steps';
import { OfferList, type ShownOffer } from '../offers/OfferList';
import { PhoneSearch, type PhoneSearchProps } from './PhoneSearch';
import { p } from './strings';
import './phone.css';

export type PhoneRoute =
  | { state: 'none' }
  | { state: 'waiting'; name: string; onGo: () => void }
  | { state: 'finding' | 'failed'; name: string; reason?: string; onEnd: () => void }
  | { state: 'ready'; name: string; meta: string; /** The floor the map shows for this step. */ floor: string; /** At a step that changes floor. */ change?: { now: string; next: string } | null; steps: readonly RouteStep[]; index: number; notes: readonly string[]; onStep: (index: number) => void; onEnd: () => void; onListen: (() => void) | null };
/** `here` is the floor the search lists first; `herePoint` the scanned point, only while it is still the start. */
export interface PhoneSheetProps extends PhoneSearchProps {
  herePoint: string | null; startName: string; startNote: string | null; notice: string | null;
  resume: { name: string; onContinue: () => void; onForget: () => void } | null;
  card: ReactNode; route: PhoneRoute; ad: ReactNode; /** The quick buttons (feature 5). */ quick: ReactNode;
  /** null while no offer is live (feature 8). */
  offers: { label: string; items: readonly ShownOffer[]; onChoose: (roomId: string) => void } | null;
}

function iconFor(step: RouteStep): LucideIcon {
  if (step.side) return step.kind === 'turn' && !step.type.startsWith('slight') ? ArrowRight : ArrowUpRight;
  return step.kind === 'vertical' ? Layers : step.kind === 'arrival' ? Check : step.kind === 'destination' ? MapPin : Navigation;
}

function StepCard({ language, route }: { language: Language; route: Extract<PhoneRoute, { state: 'ready' }> }) {
  const [listed, setListed] = useState(false);
  const { steps, index, onStep } = route; const step = steps[index], next = steps[index + 1]; const last = index >= steps.length - 1;
  const Icon = iconFor(step);
  return <section className="ph-route" data-testid="phone-step" data-step={index} aria-label={p(language, 'to', { name: route.name })}>
    <header className="ph-route-head"><p><strong>{p(language, 'to', { name: route.name })}</strong><small>{p(language, 'destination', { floor: route.meta })}</small></p>
      <button type="button" className="ph-icon" aria-pressed={listed} aria-label={p(language, 'all')} onClick={() => setListed(value => !value)} data-testid="phone-all-steps"><ListOrdered aria-hidden="true" /></button>
      <button type="button" className="ph-icon" aria-label={p(language, 'end')} onClick={route.onEnd} data-testid="phone-end"><X aria-hidden="true" /></button></header>
    {listed ? <ol className="ph-steps" data-testid="phone-steps">{steps.map((item, at) => <li key={`${item.nodeId}-${at}`}><button type="button" aria-current={at === index ? 'step' : undefined} onClick={() => { onStep(at); setListed(false); }}>{item.text[language]}{item.note && <small>{item.note[language]}</small>}</button></li>)}</ol>
      : <><div className="ph-step"><span className="ph-step-icon" data-side={step.side} aria-hidden="true"><Icon /></span>
        <div role="status" aria-live="polite" aria-atomic="true"><small>{p(language, 'step', { n: index + 1, total: steps.length })} · {route.floor}</small><p data-testid="phone-step-text">{step.text[language]}</p>{step.note && <small data-testid="phone-step-note">{step.note[language]}</small>}</div>
        {route.onListen && <button type="button" className="ph-icon" aria-label={p(language, 'listen')} onClick={route.onListen}><Volume2 aria-hidden="true" /></button>}</div>
      {route.change && <p className="ph-change" data-testid="phone-floor-change">{p(language, 'change', route.change)}</p>}
      {next && <p className="ph-then"><b>{p(language, 'then')}</b> {next.text[language]}</p>}
      {(index === 0 || last) && route.notes.map(note => <p key={note} className="ph-note">{note}</p>)}</>}
    <div className="ph-pair"><button type="button" className="ph-button" disabled={index <= 0} onClick={() => onStep(index - 1)} data-testid="phone-back">{p(language, 'back')}</button>
      {last ? <button type="button" className="ph-button ph-main" onClick={route.onEnd} data-testid="phone-done">{p(language, 'done')}</button>
        : <button type="button" className="ph-button ph-main" onClick={() => onStep(index + 1)} data-testid="phone-next">{p(language, 'next')}</button>}</div>
  </section>;
}

function Offers({ language, offers, onClose }: { language: Language; offers: NonNullable<PhoneSheetProps['offers']>; onClose: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  return <section className="ph-offers" data-testid="phone-offers" onKeyDown={event => { if (event.key === 'Escape') onClose(); }}>
    <header><h2 ref={heading} tabIndex={-1}>{offers.label}</h2><button type="button" className="ph-icon" aria-label={t(language, 'close')} onClick={onClose} data-testid="phone-offers-close"><X aria-hidden="true" /></button></header>
    <OfferList language={language} label={offers.label} items={offers.items} onChoose={id => { onClose(); offers.onChoose(id); }} />
  </section>;
}

export function PhoneSheet(props: PhoneSheetProps) {
  const { language, route, resume, offers } = props; const [searching, setSearching] = useState(false); const [showOffers, setShowOffers] = useState(false);
  const close = () => { setSearching(false); props.onQuery(''); };
  const body = props.card ? <div className="ph-card">{props.card}</div>
    : searching ? <PhoneSearch {...props} onClose={close} />
    : showOffers && offers ? <Offers language={language} offers={offers} onClose={() => setShowOffers(false)} />
    : route.state === 'ready' ? <StepCard key={route.name} language={language} route={route} />
    : route.state === 'finding' || route.state === 'failed' ? <section className="ph-route"><header className="ph-route-head"><p role="status"><strong>{p(language, 'to', { name: route.name })}</strong><small>{route.state === 'failed' ? route.reason || p(language, 'failed') : p(language, 'finding')}</small></p><button type="button" className="ph-icon" aria-label={p(language, 'end')} onClick={route.onEnd} data-testid="phone-end"><X aria-hidden="true" /></button></header></section>
    : <section className="ph-home" data-testid="phone-home">
      {props.notice && <p className="ph-notice" role="status" data-testid="phone-notice">{props.notice}</p>}
      <p className="ph-here" data-here={props.herePoint ? '' : undefined} data-testid="phone-start"><MapPin aria-hidden="true" /><span><small>{p(language, props.herePoint ? 'here' : 'startsAt')}</small><strong>{props.herePoint ?? props.startName}</strong></span></p>
      {!props.herePoint && props.startNote && <p className="ph-note">{props.startNote}</p>}
      {resume && <div className="ph-resume" data-testid="phone-resume"><button type="button" className="ph-button ph-main" onClick={resume.onContinue} data-testid="phone-resume-go">{p(language, 'resume', { name: resume.name })}</button><button type="button" className="ph-button" onClick={resume.onForget} data-testid="phone-resume-forget">{p(language, 'forget')}</button></div>}
      {route.state === 'waiting' && <button type="button" className="ph-button ph-main" onClick={route.onGo} data-testid="phone-go">{p(language, 'go', { name: route.name })}</button>}
      <button type="button" className={`ph-button ph-where${resume || route.state === 'waiting' ? '' : ' ph-main'}`} onClick={() => setSearching(true)} data-testid="phone-where"><Search aria-hidden="true" />{p(language, 'where')}</button>
      {offers && <button type="button" className="ph-button" onClick={() => setShowOffers(true)} data-testid="phone-offers-open"><Tag aria-hidden="true" />{offers.label}</button>}
      {props.quick}
      {props.ad}
    </section>;
  return <aside className="ph-sheet" aria-label={p(language, 'sheet')} data-testid="phone-sheet">{body}</aside>;
}
