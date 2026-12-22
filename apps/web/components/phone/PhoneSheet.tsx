'use client';
// Owns: the bottom sheet of the phone page (T302): one thing at a time, within reach of a thumb: where you are and the search button, the search list, the offers, a place's card, or the
// current step in large type with Back and Next. The map above it takes the rest of the screen and is never covered.
// Does not own: any state of the route or the search (WayfindingApp passes it), the card's content (../room-popup), the saved route (../../lib/saved-route.ts) or the ad (PhoneAd.tsx).
// Tests: tests/e2e/phone-qr.qa.spec.ts
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, ArrowUpRight, Check, Layers, ListOrdered, MapPin, Navigation, Search, Tag, Volume2, X, type LucideIcon } from 'lucide-react';
import type { Language, Room } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import type { RouteStep } from '../../lib/route-steps';
import { roomName } from '../../lib/display-name';
import { blockLabel } from '../../lib/destination-block';
import { PlaceLogo } from '../PlaceLogo';
import { OfferList, type ShownOffer } from '../offers/OfferList';
import { OfferMark } from '../offers/OfferMark';
import { p } from './strings';
import './phone.css';

type ListPlace = Pick<Room, 'id' | 'code' | 'name' | 'category' | 'floorId' | 'place' | 'availability'>;
export type PhoneRoute =
  | { state: 'none' }
  | { state: 'waiting'; name: string; onGo: () => void }
  | { state: 'finding' | 'failed'; name: string; reason?: string; onEnd: () => void }
  | { state: 'ready'; name: string; meta: string; /** The floor the map shows for this step. */ floor: string; /** At a step that changes floor. */ change?: { now: string; next: string } | null; steps: readonly RouteStep[]; index: number; notes: readonly string[]; onStep: (index: number) => void; onEnd: () => void; onListen: (() => void) | null };
export interface PhoneSheetProps {
  language: Language;
  /** The scanned point, only while it is still the start. */
  here: string | null; startName: string; startNote: string | null; notice: string | null;
  resume: { name: string; onContinue: () => void; onForget: () => void } | null;
  floors: readonly { id: string; name: string }[]; floorId: string; onFloor: (id: string) => void;
  query: string; onQuery: (value: string) => void; places: readonly ListPlace[]; placeMeta: (place: ListPlace) => string; onPlace: (id: string) => void;
  accessibleOnly: boolean; onAccessibleOnly: (value: boolean) => void;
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

function SearchList({ onClose, ...props }: PhoneSheetProps & { onClose: () => void }) {
  const { language } = props; const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus({ preventScroll: true }); }, []);
  return <section className="ph-search" data-testid="phone-search" onKeyDown={event => { if (event.key === 'Escape') onClose(); }}>
    <div className="ph-search-bar"><label className="sr-only" htmlFor="phone-search-input">{t(language, 'search')}</label><Search aria-hidden="true" />
      <input ref={input} id="phone-search-input" type="search" enterKeyHint="search" autoComplete="off" value={props.query} placeholder={p(language, 'searchPlaceholder')} onChange={event => props.onQuery(event.target.value)} />
      <button type="button" className="ph-icon" aria-label={p(language, 'closeSearch')} onClick={onClose} data-testid="phone-search-close"><X aria-hidden="true" /></button></div>
    <div className="ph-floors" role="group" aria-label={t(language, 'floor')}>{props.floors.map(floor => <button key={floor.id} type="button" aria-pressed={floor.id === props.floorId} onClick={() => props.onFloor(floor.id)}>{floor.name}</button>)}</div>
    <label className="ph-check"><input type="checkbox" checked={props.accessibleOnly} onChange={event => props.onAccessibleOnly(event.target.checked)} />{t(language, 'accessibleOnly')}</label>
    <div className="ph-list" role="group" aria-label={p(language, 'results')}>{props.places.map(place => <button key={place.id} type="button" data-room-id={place.id} onClick={() => { onClose(); props.onPlace(place.id); }}>
      <PlaceLogo room={place} className="ph-logo" fallback={<MapPin aria-hidden="true" />} /><span><strong>{roomName(place, language)}</strong><small>{props.placeMeta(place)}{blockLabel(place, language) && <> <span className="place-mark">{blockLabel(place, language)}</span></>}<OfferMark roomId={place.id} /></small></span></button>)}
      {!props.places.length && <p className="ph-note">{t(language, 'noResults')}</p>}</div>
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
    : searching ? <SearchList {...props} onClose={close} />
    : showOffers && offers ? <Offers language={language} offers={offers} onClose={() => setShowOffers(false)} />
    : route.state === 'ready' ? <StepCard key={route.name} language={language} route={route} />
    : route.state === 'finding' || route.state === 'failed' ? <section className="ph-route"><header className="ph-route-head"><p role="status"><strong>{p(language, 'to', { name: route.name })}</strong><small>{route.state === 'failed' ? route.reason || p(language, 'failed') : p(language, 'finding')}</small></p><button type="button" className="ph-icon" aria-label={p(language, 'end')} onClick={route.onEnd} data-testid="phone-end"><X aria-hidden="true" /></button></header></section>
    : <section className="ph-home" data-testid="phone-home">
      {props.notice && <p className="ph-notice" role="status" data-testid="phone-notice">{props.notice}</p>}
      <p className="ph-here" data-here={props.here ? '' : undefined} data-testid="phone-start"><MapPin aria-hidden="true" /><span><small>{p(language, props.here ? 'here' : 'startsAt')}</small><strong>{props.here ?? props.startName}</strong></span></p>
      {!props.here && props.startNote && <p className="ph-note">{props.startNote}</p>}
      {resume && <div className="ph-resume" data-testid="phone-resume"><button type="button" className="ph-button ph-main" onClick={resume.onContinue} data-testid="phone-resume-go">{p(language, 'resume', { name: resume.name })}</button><button type="button" className="ph-button" onClick={resume.onForget} data-testid="phone-resume-forget">{p(language, 'forget')}</button></div>}
      {route.state === 'waiting' && <button type="button" className="ph-button ph-main" onClick={route.onGo} data-testid="phone-go">{p(language, 'go', { name: route.name })}</button>}
      <button type="button" className={`ph-button ph-where${resume || route.state === 'waiting' ? '' : ' ph-main'}`} onClick={() => setSearching(true)} data-testid="phone-where"><Search aria-hidden="true" />{p(language, 'where')}</button>
      {offers && <button type="button" className="ph-button" onClick={() => setShowOffers(true)} data-testid="phone-offers-open"><Tag aria-hidden="true" />{offers.label}</button>}
      {props.quick}
      {props.ad}
    </section>;
  return <aside className="ph-sheet" aria-label={p(language, 'sheet')} data-testid="phone-sheet">{body}</aside>;
}
