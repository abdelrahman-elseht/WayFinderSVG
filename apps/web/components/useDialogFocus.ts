'use client';
// Owns: focus and keys of a modal choice (route choice, maintenance message): focus in on opening, Tab kept inside, Escape closes, focus given back.
// Does not own: the look or the content of the dialog.
import { useEffect, useRef, type RefObject } from 'react';

/** `target` gets the focus when the dialog opens. `onClose` may change between renders. */
export function useDialogFocus(target: RefObject<HTMLElement | null>, onClose: () => void) {
  const openerRef = useRef<Element | null>(null);
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    openerRef.current = document.activeElement;
    // Focus moves in the next frame: focus() forces a full style and layout pass, which cost about 30 ms inside the Go here tap (D038).
    const focusFrame = window.requestAnimationFrame(() => target.current?.focus({ preventScroll: true }));
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close.current();
      if (event.key !== 'Tab') return;
      const dialog = target.current?.closest('[role="dialog"]');
      const focusable = dialog
        ? Array.from(dialog.querySelectorAll<HTMLButtonElement>('button')).filter(button => !button.disabled)
        : [];
      if (focusable.length < 2) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      window.cancelAnimationFrame(focusFrame);
      document.body.style.overflow = previousOverflow;
      // Given back in the next frame for the same reason (a forced layout inside the choice tap).
      const opener = openerRef.current;
      if (opener instanceof HTMLElement) window.requestAnimationFrame(() => { if (opener.isConnected) opener.focus({ preventScroll: true }); });
    };
  }, [target]);
}
