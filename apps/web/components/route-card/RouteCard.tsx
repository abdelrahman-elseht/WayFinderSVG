'use client';
// Owns: the "on the way" card of the main screen (design 2A, D164): the progress line at its top edge, the arrow square, "To {place} · Step n of m",
// the current and next step, the Pause / Continue, Whole map and End buttons, the arrival look (Done, Play again), the partial-route and detour lines,
// the finding and "no route" states, and opening "All steps". It also writes how much of the map it covers (`--route-room`), so the route stays framed above it.
// Does not own: playback, the current step and what the buttons do (WayfindingApp.tsx), the step sentences (../RouteCaptions.tsx, lib/route-steps.ts),
// the slider itself (../RouteScrubber.tsx) or the list of All steps (RouteSteps.tsx). Low reach and phones have their own route screens.
// The card's height is the same for every step: all steps are laid out on top of each other, unseen, and only the current one shows.
// Tests: tests/integration/route-card.test.tsx
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { ArrowRight, Check, ChevronUp, CornerUpRight, Map as MapIcon, MapPin, Navigation, Pause, Play, RotateCcw, Route as RouteIcon, X } from 'lucide-react';
import type { Language } from '@wayfinding/map-engine';
import { getDirection, t, type TranslationKey } from '@wayfinding/i18n';
import type { RouteStep } from '../../lib/route-steps';
import type { PlaybackPhase } from '../routePlayback';
import { RouteCaptions, iconFor, longStep, mirror } from '../RouteCaptions';
import { ClosureLine } from '../closures/ClosureLine';
import { AltText, SignLabel } from '../a11y/AltText';
import { RouteSteps, type RouteNotes } from './RouteSteps';
import './route-card.css';

export interface RouteCardProps {
  language: Language;
  placeName: string;
  /** ready: there is a route. finding: its floors are still loading. failed: there is none (or a closure cuts it off). */
  state: 'finding' | 'ready' | 'failed';
  /** Why there is no route. */ reason?: string;
  steps: readonly RouteStep[]; index: number;
  /** The step has been passed and the next is not due (RouteCaptions). */ onward: boolean;
  /** The keyboard panel announces the steps itself (D029). */ quiet: boolean;
  /** Captions on in the CMS and by the visitor: without them the card has no step sentences. */ captions: boolean;
  phase: PlaybackPhase;
  reducedMotion: boolean;
  /** The route ends at the mapped end of the drawing: the card says so at once, and never says the visitor has arrived. */ partial: boolean;
  /** Why the route goes another way (a closure). */ detour?: string;
  notes: RouteNotes;
  wholeMap: boolean;
  /** Low reach: "Whole map" puts the view back once; it is not a switch. */ wholeMapAction?: boolean;
  /** The progress line, while there is playback. */ scrubber: ReactNode;
  onToggle: () => void; onReplay: () => void; onWholeMap: () => void;
  /** `detail` is 0 when the keyboard or a screen reader pressed. */ onEnd: (press: MouseEvent) => void;
}

/** The least room left between the header and the opened card, px. */
const CARD_GAP = 8;
/** "All steps" never takes the card above the header: the list gets the height that is free and scrolls inside it.
 *  Where that is less than about three rows, it takes the step's place (route-card.css `[data-list-only]`); its current row says the same. */
function fitList(card: HTMLElement, list: HTMLElement, space: HTMLElement) {
  const scroll = list.scrollTop;
  const header = card.closest('.wayfinding-app')?.querySelector('.app-header')?.getBoundingClientRect().bottom ?? 0;
  const limit = Math.max(header, space.getBoundingClientRect().top) + CARD_GAP;
  const free = () => { list.style.maxHeight = ''; return list.offsetHeight && list.offsetHeight - Math.max(0, limit - card.getBoundingClientRect().top); };
  card.removeAttribute('data-list-only');
  let height = free();
  if (!list.offsetHeight) return; // nothing is laid out
  const rows = list.querySelectorAll('li').length;
  if (height < 3 * list.querySelector('ol')!.offsetHeight / rows) { card.setAttribute('data-list-only', ''); height = free(); }
  list.style.maxHeight = `${Math.max(0, Math.floor(height))}px`;
  list.scrollTop = scroll;
}
const LABELS: readonly TranslationKey[] = ['ttsPause', 'ttsContinue', 'ttsPlay', 'routeDone'];
const fill = (text: string, n: number, total: number) => text.replace('{n}', String(n)).replace('{total}', String(total));

export function RouteCard(props: RouteCardProps) {
  const { language, state, steps, onward, phase, partial } = props;
  const rtl = getDirection(language) === 'rtl';
  const card = useRef<HTMLElement>(null); const toggle = useRef<HTMLButtonElement>(null); const main = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [props.placeName]);
  const ready = state === 'ready' && steps.length > 0;
  const arrived = ready && phase === 'complete';
  const index = Math.min(Math.max(props.index, 0), steps.length - 1);
  const current = steps[index];

  // Chosen from the planning panel, which hides as the card appears: the keyboard comes here instead of being dropped.
  useLayoutEffect(() => { if (document.activeElement?.closest('.search-layer')) main.current?.focus({ preventScroll: true }); }, []);
  const fit = useRef(() => {});
  // The map is framed above the card (route-card.css `.map-free`). Measured when the card or its row changes size, never per frame.
  useLayoutEffect(() => {
    const element = card.current; const space = element?.closest<HTMLElement>('.map-workspace');
    if (!element || !space) return;
    const measure = () => {
      // "All steps" opens over the map and does not move it: the room is measured only while the list is closed.
      const list = element.querySelector<HTMLElement>('.route-all');
      if (list && !list.hidden) return fitList(element, list, space);
      element.removeAttribute('data-list-only'); list?.style.removeProperty('max-height');
      const room = space.getBoundingClientRect().bottom - element.getBoundingClientRect().top;
      space.style.setProperty('--route-room', `${Math.max(0, Math.round(room))}px`);
    };
    fit.current = measure;
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    for (const item of [element, element.closest('.map-bottom-row'), space]) if (item) observer?.observe(item);
    return () => { observer?.disconnect(); space.style.removeProperty('--route-room'); };
  }, []);

  // Opening and closing are fitted before the frame is painted.
  useLayoutEffect(() => fit.current(), [open]);

  const Turn = !current ? Navigation : onward ? ArrowRight : arrived ? (partial ? MapPin : Check) : current.type === 'left' || current.type === 'right' ? CornerUpRight : iconFor(current);
  const turn = onward ? 'is-onward' : current && mirror(current);
  const label: TranslationKey = arrived ? 'routeDone' : phase === 'playing' ? 'ttsPause' : phase === 'paused' || phase === 'complete' ? 'ttsContinue' : 'ttsPlay';
  const name = t(language, arrived ? 'routeDone' : phase === 'playing' ? 'playbackPause' : label === 'ttsPlay' ? 'playbackStart' : 'playbackContinue');
  const MainIcon = arrived ? Check : phase === 'playing' ? Pause : Play;
  const word = (key: TranslationKey) => <SignLabel text={t(language, key)} language={language} />;
  // "To {place} · Step n of m": a long place name is cut with an ellipsis, the step number is always whole and never starts or ends a line.
  const meta = (at: number, testId?: string) => <p className="route-meta">
    <span className="route-place" title={props.placeName}>{t(language, 'routeTo')} <bdi><SignLabel text={props.placeName} language={language} /></bdi></span>
    {ready && <span className="route-count">{' · '}<span data-testid={testId}>{fill(t(language, 'routeStepOf'), at + 1, steps.length)}</span></span>}
  </p>;
  const side = (testId: string, Icon: typeof X, key: TranslationKey, onClick: (press: MouseEvent) => void, more: { 'aria-label'?: string } = {}) =>
    <button type="button" className="route-side" data-testid={testId} onClick={onClick} {...more}><Icon aria-hidden="true" /><span>{word(key)}</span></button>;

  return <section ref={card} className={`route-card ${state === 'ready' ? 'ok' : state}`} data-testid="route-card" data-arrived={arrived ? '' : undefined} dir={rtl ? 'rtl' : 'ltr'} lang={language} aria-label={t(language, 'directions')}
    onKeyDown={event => { if (open && event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setOpen(false); toggle.current?.focus(); } }}>
    {ready && props.scrubber}
    {ready && <RouteSteps id="route-all-steps" open={open} language={language} steps={steps} index={index} current={phase !== 'idle'} partial={partial} notes={props.notes} placeName={props.placeName} />}
    {partial && ready && <p className="route-partial-notice" data-testid="partial-route-note">{t(language, 'partialRouteNote')}</p>}
    {ready && props.detour && <ClosureLine text={props.detour} />}
    <div className="route-main">
      <span className="route-arrow" aria-hidden="true"><Turn className={turn} /></span>
      <div className="route-head">
        {/* The shown group and one unseen copy for every step share one cell: the card keeps the tallest one's height and the shown group sits in its middle. */}
        <div className="route-stack">
          <div className="route-group">
            {meta(index, 'route-step-number')}
            {ready && props.captions && <RouteCaptions steps={steps} index={index} onward={onward} language={language} rtl={rtl} quiet={props.quiet} icons={false} nextLabel={t(language, 'routeThen')} />}
            {state === 'finding' && <p className="route-big" role="status">{t(language, 'loading')}</p>}
            {state === 'failed' && <><p className="route-big">{t(language, 'routeNotFound')}</p><p className="route-reason">{props.reason || t(language, 'noConnectingRoute')}</p></>}
          </div>
          {ready && props.captions && steps.flatMap((step, at) => [false, true].map(passed => <div key={`${at}-${passed}`} className="route-group route-sizer" aria-hidden="true">
            {meta(at)}
            <div className="route-captions">
              <p className="caption-current" data-long={longStep(passed ? t(language, 'stepContinue') : step.text[language])}><span><AltText text={passed ? t(language, 'stepContinue') : step.text[language]} language={language} /></span></p>
              {!passed && step.note && <p className="caption-note">{step.note[language]}</p>}
              {steps[at + 1] && <p className="caption-next"><small>{t(language, 'routeThen')}</small><span><AltText text={steps[at + 1].text[language]} language={language} /></span></p>}
            </div>
          </div>))}
        </div>
        {ready && <button ref={toggle} type="button" className="route-all-toggle" data-testid="route-all-steps" aria-expanded={open} aria-controls="route-all-steps" aria-label={t(language, 'routeAllSteps')} onClick={() => setOpen(value => !value)}><ChevronUp aria-hidden="true" /></button>}
      </div>
      <div className="route-buttons" role="group" aria-label={t(language, 'mapControls')}>
        {ready ? <>
          {/* One button and one width for its four words, so nothing moves when they change (D153). Enter and Space on it are its own during the floor notice. */}
          <button ref={main} type="button" className="route-main-button" data-testid="route-toggle" data-playback-key="" aria-label={name} onClick={arrived ? props.onEnd : props.onToggle}>
            <MainIcon aria-hidden="true" />
            <span className="route-toggle-label">{LABELS.map(key => <span key={key} data-off={key === label ? undefined : ''} aria-hidden={key !== label}>{word(key)}</span>)}</span>
          </button>
          {arrived && !props.reducedMotion && side('route-replay', RotateCcw, 'routeAgain', props.onReplay)}
          {/* With reduced motion the map is always whole: there is nothing to switch. */}
          {/* It says what the next press does, not a state. Both labels hold one place, so nothing moves when they change. */}
          {!props.reducedMotion && <button type="button" className="route-side" data-testid="whole-map-toggle" onClick={props.onWholeMap}>
            {props.wholeMap && !props.wholeMapAction ? <RouteIcon aria-hidden="true" /> : <MapIcon aria-hidden="true" />}
            <span className="route-toggle-label">{(['wholeMap', 'followRoute'] as const).map(key => { const off = (key === 'followRoute') !== (props.wholeMap && !props.wholeMapAction); return <span key={key} data-off={off ? '' : undefined} aria-hidden={off}>{word(key)}</span>; })}</span>
          </button>}
          {!arrived && side('route-end', X, 'routeEnd', props.onEnd, { 'aria-label': t(language, 'routeEndName') })}
        </> : <button ref={main} type="button" className="route-main-button" data-testid="route-end" aria-label={t(language, 'routeEndName')} onClick={props.onEnd}><X aria-hidden="true" /><span>{word('routeEnd')}</span></button>}
      </div>
    </div>
  </section>;
}
