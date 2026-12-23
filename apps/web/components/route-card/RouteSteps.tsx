'use client';
// Owns: "All steps" inside the route card: every step with the current one marked, and the notes that belong to the whole route
// (distance or "on floor plan", drawing note, start and destination notes, the floor change, the destination in Braille or signs).
// Does not own: opening it or the partial-route and detour lines, which the card shows even while this is closed (RouteCard.tsx).
// Tests: tests/integration/route-card.test.tsx
import { useEffect, useRef } from 'react';
import type { Language } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import type { RouteStep } from '../../lib/route-steps';
import { AltText, DestinationAlt } from '../a11y/AltText';

export interface RouteNotes { distance: string; drawing: boolean; start?: string; destination?: string; /** Which floor the route goes to. */ floorChange?: string }

export function RouteSteps({ id, open, language, steps, index, current, partial, notes, placeName }: {
  id: string; open: boolean; language: Language; steps: readonly RouteStep[]; index: number; /** Mark the current step. */ current: boolean; partial: boolean; notes: RouteNotes; placeName: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  // Opened in the middle of a route: the current step is brought into the list's own view (Low reach on an upright
  // screen shows the list without opening it).
  useEffect(() => { if (open || box.current?.getClientRects().length) box.current?.querySelector('[aria-current="step"]')?.scrollIntoView?.({ block: 'nearest' }); }, [open, index]);
  return <div ref={box} id={id} className="route-all" hidden={!open} tabIndex={0} role="region" aria-label={t(language, 'routeAllSteps')} data-testid="route-all">
    <h2>{t(language, partial ? 'partialRoute' : 'directions')}</h2>
    <DestinationAlt name={placeName} language={language} />
    <p><strong>{notes.distance}</strong></p>
    {notes.drawing && <p>{t(language, 'drawingRouteNote')}</p>}
    {notes.start && <p>{t(language, 'start')}: {notes.start}</p>}
    {notes.destination && <p data-testid="arrival-note">{notes.destination}</p>}
    {notes.floorChange && <p data-testid="floor-transition-status">{notes.floorChange}</p>}
    <ol data-testid="route-steps">{steps.map((step, at) => <li key={`${step.nodeId}-${step.kind}-${at}`} aria-current={current && at === index ? 'step' : undefined}><AltText text={step.text[language]} language={language} />{step.note && <small className="route-step-note">{step.note[language]}</small>}</li>)}</ol>
  </div>;
}
