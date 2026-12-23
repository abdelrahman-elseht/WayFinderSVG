'use client';
// Owns: keeping unsaved work in the Content studio: the browser's own prompt when the page is left, and the studio's question (Save draft / Discard /
// Stay) before it leaves itself (floor change, Navigation editor link).
// Does not own: what counts as unsaved or how it is saved (CmsEditor.tsx, venue/venue-cms.tsx, KioskSettingsPanel.tsx).
// Tests: tests/integration/cms-leave.test.tsx
import { useEffect, useRef, type KeyboardEvent } from 'react';
import { navigate } from './navigate';

/** Set once the visitor has answered: the browser then has nothing left to ask. */
let leaving = false;
/** A new studio page starts with nothing answered. */
export function useLeaveReset() { useEffect(() => { leaving = false; }, []); }
export function leaveTo(url: string) { leaving = true; navigate(url); }

export function useLeaveGuard(unsaved: boolean) {
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent) => { if (!leaving) event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);
}

export function LeaveDialog({ language, busy, error, onSave, onDiscard, onStay }: { language: 'en' | 'ar'; busy: boolean; error: string; onSave: () => void; onDiscard: () => void; onStay: () => void }) {
  const stay = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const say = (en: string, ar: string) => language === 'ar' ? ar : en;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    stay.current?.focus();
    return () => before?.focus();
  }, []);
  function keys(event: KeyboardEvent) {
    if (event.key === 'Escape') { event.preventDefault(); if (!busy) onStay(); return; }
    if (event.key !== 'Tab') return;
    const buttons = [...box.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
    const first = buttons[0]; const last = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }
  return <div className="cms-leave">
    <div ref={box} className="cms-leave-box" role="alertdialog" aria-modal="true" aria-labelledby="cms-leave-title" aria-describedby="cms-leave-text" onKeyDown={keys}>
      <h2 id="cms-leave-title">{say('Unsaved changes', 'تغييرات غير محفوظة')}</h2>
      <p id="cms-leave-text">{say('Leaving now loses the changes that are not saved.', 'المغادرة الآن تفقد التغييرات غير المحفوظة.')}</p>
      {error && <p className="cms-error" dir="auto">{error}</p>}
      <div className="cms-leave-actions">
        <button type="button" className="cms-publish" disabled={busy} onClick={onSave}>{say('Save draft', 'حفظ المسودة')}</button>
        <button type="button" disabled={busy} onClick={onDiscard}>{say('Discard', 'تجاهل')}</button>
        <button ref={stay} type="button" disabled={busy} onClick={onStay}>{say('Stay', 'البقاء')}</button>
      </div>
    </div>
  </div>;
}
