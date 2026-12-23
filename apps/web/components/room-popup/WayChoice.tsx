'use client';
// Owns: the question a card asks when its place is on another floor (D167): "Go there" turns into Lift and Escalator, side by side (lift first), with
// Back and the question above them. A closed way stays, disabled, with the reason. The question takes the focus; Escape and Back return to the card.
// The growth out of the button is CSS only (way-choice.css); reduced motion swaps plainly.
// Does not own: which ways exist or are closed, when the question is asked, or what a choice does (../WayfindingApp.tsx).
// Tests: tests/integration/way-choice.test.tsx
import { useEffect, useId, useRef } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import type { Language } from '@wayfinding/map-engine';
import { getDirection, t } from '@wayfinding/i18n';
import { SignLabel } from '../a11y/AltText';
import './way-choice.css';

export type WayOption = {
  /** The type itself: all lifts, or all escalators that run the visitor's way, are one choice. */
  id: 'elevator' | 'escalator';
  available: boolean;
  /** The landing's words, when there is only one of it. */
  name: string;
  /** What a closure does to this choice: another way, or why it cannot be chosen now. */
  note?: string;
};
export interface WayChoiceProps { options: readonly WayOption[]; down: boolean; onChoose: (id: WayOption['id']) => void; onBack: () => void }

const PICTURES = { elevator: '/transition/elevator.webp', escalator: '/transition/escalator.webp' } as const;

export function WayChoice({ language, options, down, onChoose, onBack }: WayChoiceProps & { language: Language }) {
  const heading = useRef<HTMLHeadingElement>(null); const back = useRef(onBack); back.current = onBack;
  const id = useId();
  const Arrow = getDirection(language) === 'rtl' ? ArrowRight : ArrowLeft;
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    // Before the card's own Escape, which would close the card. A dialog over the card takes its own.
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('[role="dialog"]')) return;
      event.preventDefault(); back.current();
    };
    document.addEventListener('keydown', key, true);
    return () => document.removeEventListener('keydown', key, true);
  }, []);
  return <div className="rp-choice" data-testid="way-choice" role="group" aria-labelledby={`${id}-q`}>
    <div className="rp-choice-head">
      <button type="button" className="rp-choice-back" data-testid="way-back" onClick={onBack}><Arrow aria-hidden="true" /><span><SignLabel text={t(language, 'back')} language={language} /></span></button>
      <h3 ref={heading} id={`${id}-q`} tabIndex={-1}><SignLabel text={t(language, down ? 'wayQuestionDown' : 'wayQuestionUp')} language={language} /></h3>
    </div>
    <div className="rp-choice-ways">
      {options.map(option => {
        const why = option.note ?? (option.available ? '' : t(language, 'wayNone'));
        const detail = why || option.name;
        return <button key={option.id} type="button" className="rp-way" data-testid={`way-${option.id}`} disabled={!option.available}
          aria-labelledby={`${id}-${option.id}`} aria-describedby={detail ? `${id}-${option.id}-note` : undefined} onClick={() => onChoose(option.id)}>
          <img src={PICTURES[option.id]} alt="" width="160" height="100" decoding="async" />
          <strong id={`${id}-${option.id}`}><SignLabel text={t(language, option.id === 'elevator' ? 'wayLift' : 'wayEscalator')} language={language} /></strong>
          {detail && <small id={`${id}-${option.id}-note`}>{detail}</small>}
        </button>;
      })}
    </div>
    <p className="rp-choice-note">{t(language, 'wayAccessUnverified')}</p>
  </div>;
}
