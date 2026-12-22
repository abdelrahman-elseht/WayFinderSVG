'use client';
// Owns: keyboard and Braille-display access (slice 3, D029): three skip links, a destination search (text input + button list), the
// "route ready" summary with Start route, the directions region (current step, Next/Previous/Repeat/Where am I, step list) and the polite
// announcements and focus recovery that go with them. Hidden visually until focus is inside it (kb-nav.css), always in the accessibility tree.
// Does not own: routing, playback or which step is current (WayfindingApp passes them in and handles onStep), the quick-actions menu (QuickActions.tsx).
// Input model: Tab, Shift+Tab, Enter, Space, Escape, Up/Down in the match list and typed text only. No single-letter keys, no role="application".
// Research: docs/research/orbit-reader-20-screen-reader-2026-12-13.md section 6. Evidence: artifacts/perf/a11y-orbit-keyboard-2026-12-13.
// Tests: tests/integration/a11y-keyboard-nav.test.tsx
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { Language, Room } from '@wayfinding/map-engine';
import { getDirection, t, type TranslationKey } from '@wayfinding/i18n';
import { searchRooms } from '@wayfinding/search';
import { roomName } from '../../lib/display-name';
import { blockLabel, blockReason } from '../../lib/destination-block';
import { useOfferLabel } from '../offers/OfferMark';
import './kb-nav.css';

export type KbRouteState = 'none' | 'finding' | 'choose' | 'ready' | 'failed';
export interface KeyboardNavProps {
  language: Language;
  /** Public rooms of every floor the visitor may choose from. */
  rooms: readonly Pick<Room, 'id' | 'code' | 'name' | 'aliases' | 'place' | 'availability'>[];
  destination: { name: string; code: string } | null;
  route: KbRouteState;
  /** Step texts in the current language. */
  steps: readonly string[];
  stepIndex: number;
  playing: boolean;
  /** Increases on every kiosk reset (idle or button). */
  resetToken: number;
  /** The last reset was pressed with the keyboard (or a screen reader): only then does focus go to the search, which shows the panel. */
  resetFocus?: boolean;
  onChoose: (roomId: string) => void;
  /** Move playback to a step and pause there. */
  onStep: (index: number) => void;
}

const MAX_MATCHES = 8;
const fill = (text: string, vars: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? ''));
const focusSoon = (element: HTMLElement | null) => element?.focus();

export function KeyboardNav({ language, rooms, destination, route, steps, stepIndex, playing, resetToken, resetFocus = false, onChoose, onStep }: KeyboardNavProps) {
  const tr = (key: TranslationKey, vars: Record<string, string | number> = {}) => fill(t(language, key), vars);
  const [query, setQuery] = useState(''); const offerLabel = useOfferLabel();
  const [note, setNote] = useState({ text: '', n: 0 });
  const root = useRef<HTMLDivElement>(null); const input = useRef<HTMLInputElement>(null); const list = useRef<HTMLUListElement>(null);
  const summary = useRef<HTMLParagraphElement>(null); const directions = useRef<HTMLElement>(null);
  const cur = useRef(stepIndex); cur.current = stepIndex;
  const inside = useRef(false); const pendingFocus = useRef(false); const previous = useRef<KbRouteState>('none');
  const say = (text: string) => setNote(value => ({ text, n: value.n + 1 }));

  const matches = useMemo(() => query.trim() ? searchRooms(rooms as Room[], query, language) : [], [rooms, query, language]);
  const shown = matches.slice(0, MAX_MATCHES);
  const countText = !query.trim() ? '' : !matches.length ? t(language, 'kbNoMatches') : matches.length === 1 ? t(language, 'kbMatch1') : fill(t(language, 'kbMatch2'), { n: matches.length });
  const stepLine = (index: number) => fill(t(language, 'kbStepOf'), { n: index + 1, total: steps.length, text: steps[index] ?? '' });

  function choose(id: string) {
    // A blocked room stays in the results, so a visitor who looks for it hears why instead of "no matches".
    const room = shown.find(item => item.id === id);
    if (blockLabel(room, language)) { say(`${roomName(room!, language)}. ${blockReason(room, language) || blockLabel(room, language)}`); return; }
    setQuery(''); pendingFocus.current = true; onChoose(id);
  }
  function go(index: number, prefix = '') {
    const clamped = Math.min(steps.length - 1, Math.max(0, index));
    const edge = index < 0 ? 'kbFirst' : index > steps.length - 1 ? 'kbLast' : '';
    cur.current = clamped; onStep(clamped);
    say([playing ? t(language, 'kbPaused') : '', edge ? t(language, edge) : '', prefix, stepLine(clamped)].filter(Boolean).join(' '));
  }
  function searchKey(event: KeyboardEvent) {
    if (event.key === 'Escape' && query) { event.preventDefault(); setQuery(''); focusSoon(input.current); return; }
    const buttons = [...(list.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
    if (event.target === input.current) {
      if (event.key === 'Enter') { event.preventDefault(); if (shown.length === 1) choose(shown[0].id); else focusSoon(buttons[0] ?? null); }
      else if (event.key === 'ArrowDown' && buttons.length) { event.preventDefault(); focusSoon(buttons[0]); }
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
      focusSoon(at + (event.key === 'ArrowDown' ? 1 : -1) < 0 ? input.current : buttons[Math.min(buttons.length - 1, at + (event.key === 'ArrowDown' ? 1 : -1))]);
    }
  }
  function skip(target: string) {
    return (event: { preventDefault: () => void }) => { event.preventDefault(); focusSoon(document.getElementById(target)); };
  }

  // After a choice focus moves to the summary; once the route is ready (or failed) it goes there again if focus is still here.
  useEffect(() => {
    if (!destination) return;
    const here = !document.activeElement || document.activeElement === document.body || root.current?.contains(document.activeElement);
    if (pendingFocus.current && here) focusSoon(summary.current);
    if (route === 'ready' || route === 'failed') pendingFocus.current = false;
    if (previous.current !== 'none' && previous.current !== route && (route === 'ready' || route === 'failed')) say(tr(route === 'ready' ? 'kbReady' : 'kbFailed', destination));
    previous.current = route;
  }, [destination?.name, destination?.code, route]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!destination) previous.current = 'none'; }, [destination]);
  // Reset (idle or button): clear the form, announce it, and after a keyboard reset focus the search field.
  useEffect(() => {
    if (!resetToken) return;
    setQuery(''); pendingFocus.current = false; inside.current = false; if (resetFocus) focusSoon(input.current); say(t(language, 'kbSessionReset'));
  }, [resetToken]); // eslint-disable-line react-hooks/exhaustive-deps
  // Focus never lost: if the element that had focus here was removed, go to the summary or the search field.
  useEffect(() => {
    if (inside.current && (!document.activeElement || document.activeElement === document.body)) { inside.current = false; focusSoon(destination ? summary.current : input.current); }
  }, [destination, route, steps.length]);

  const ready = route === 'ready' && steps.length > 0;
  const summaryKey = route === 'ready' ? 'kbReady' : route === 'failed' ? 'kbFailed' : route === 'choose' ? 'kbChoose' : 'kbFinding';
  return <>
    <a className="skip-link" href="#kb-search" onClick={skip('kb-search-input')}>{t(language, 'kbSkipSearch')}</a>
    <a className="skip-link" href="#kb-directions" onClick={skip('kb-directions')}>{t(language, 'kbSkipDirections')}</a>
    <a className="skip-link" href="#qa-open" onClick={skip('qa-open')}>{t(language, 'kbSkipAccess')}</a>
    <div ref={root} className="kb-nav" role="region" aria-label={t(language, 'kbRegion')} dir={getDirection(language)} lang={language}
      onFocus={() => { inside.current = true; }} onBlur={event => { if (event.relatedTarget && !root.current?.contains(event.relatedTarget as Node)) inside.current = false; }}>
      <div id="kb-search" role="search" aria-label={t(language, 'kbSkipSearch')} onKeyDown={searchKey}>
        <label htmlFor="kb-search-input">{t(language, 'kbSearchLabel')}</label>
        <input id="kb-search-input" ref={input} type="text" value={query} autoComplete="off" aria-describedby="kb-search-hint kb-count"
          onChange={event => setQuery(event.target.value)} />
        <p id="kb-search-hint" className="kb-hint">{t(language, 'kbSearchHint')}</p>
        <p id="kb-count" role="status" aria-live="polite">{countText}</p>
        {shown.length > 0 && <ul ref={list} aria-label={t(language, 'kbMatchList')}>
          {shown.map(room => <li key={room.id}><button type="button" className="kb-match" onClick={() => choose(room.id)}>{[roomName(room, language), room.code, blockLabel(room, language), offerLabel(room.id)].filter(Boolean).join(', ')}</button></li>)}
        </ul>}
      </div>
      {destination && <div className="kb-summary">
        <p id="kb-summary" ref={summary} tabIndex={-1}>{tr(summaryKey, destination)}</p>
        {ready && <button type="button" onClick={() => { go(0); focusSoon(directions.current); }}>{t(language, 'kbStart')}</button>}
      </div>}
      <section id="kb-directions" ref={directions} tabIndex={-1} aria-labelledby="kb-dir-title">
        <h2 id="kb-dir-title">{t(language, 'kbDirections')}</h2>
        {ready ? <>
          <p id="kb-current" tabIndex={0}>{stepLine(Math.min(stepIndex, steps.length - 1))}</p>
          <div className="kb-steps-actions" role="group" aria-label={t(language, 'kbDirections')}>
            <button type="button" onClick={() => go(cur.current + 1)}>{t(language, 'kbNext')}</button>
            <button type="button" onClick={() => go(cur.current - 1)}>{t(language, 'kbPrev')}</button>
            <button type="button" onClick={() => go(cur.current)}>{t(language, 'kbRepeat')}</button>
            <button type="button" onClick={() => say(stepLine(Math.min(cur.current, steps.length - 1)))}>{t(language, 'kbWhere')}</button>
          </div>
          <ol>{steps.map((text, index) => <li key={index} aria-current={index === stepIndex ? 'step' : undefined}>{text}</li>)}</ol>
        </> : <p>{t(language, 'kbNoRoute')}</p>}
      </section>
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid="kb-live"><span key={note.n}>{note.text}</span></div>
    </div>
  </>;
}
