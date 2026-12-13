// Owns: the idle warning dialog: a countdown to the automatic restart, "I'm still here" (extends) and "Start over now". Lazy: fetched when the
// first warning is due. Does not own: when the warning appears or what a restart resets (QuickActions.tsx, settings-model.ts idle timer).
// Tests: tests/integration/a11y-quick-actions.test.tsx
import { useEffect, useRef, useState } from 'react';
import { getDirection } from '@wayfinding/i18n';
import type { Language } from '@wayfinding/map-engine';
import './a11y-panel.css';
import { a11yStrings } from './strings';

export default function IdleDialog({ language, deadline, onStay, onExpire }: { language: Language; deadline: number; onStay: () => void; onExpire: () => void }) {
  const x = a11yStrings[language];
  const [left, setLeft] = useState(() => Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
  const stay = useRef<HTMLButtonElement>(null);
  // Escape is "I'm still here"; focus goes back to where it was (D029).
  const before = useRef<Element | null>(null);
  useEffect(() => { before.current ??= document.activeElement; stay.current?.focus(); }, []);
  const keepWaiting = () => { onStay(); (before.current as HTMLElement | null)?.focus?.(); };
  useEffect(() => {
    const id = setInterval(() => setLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000))), 1000);
    return () => clearInterval(id);
  }, [deadline]);
  return <div className="qa-idle-backdrop" dir={getDirection(language)} lang={language}>
    <div className="qa-idle" role="alertdialog" aria-modal="true" aria-labelledby="qa-idle-title" aria-describedby="qa-idle-body" data-testid="idle-dialog"
      onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); keepWaiting(); } else if (event.key === 'Tab') { event.preventDefault(); (document.activeElement === stay.current ? event.currentTarget.querySelector<HTMLElement>('.qa-idle-now') : stay.current)?.focus(); } }}>
      <h2 id="qa-idle-title">{x.idleTitle}</h2>
      <p id="qa-idle-body">{x.idleBody} <strong data-testid="idle-countdown">{left}</strong> {x.seconds}</p>
      <div className="qa-idle-actions">
        <button ref={stay} type="button" className="qa-idle-stay" onClick={keepWaiting} data-testid="idle-stay">{x.stay}</button>
        <button type="button" className="qa-idle-now" onClick={onExpire} data-testid="idle-now">{x.startOver}</button>
      </div>
    </div>
  </div>;
}
