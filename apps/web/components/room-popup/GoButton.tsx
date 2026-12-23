'use client';
// Owns: the main button of the pop-up cards (Go there / See similar), and where the keyboard goes when it is taken away: at the end of this
// card's own route "Go there" leaves (D164), and focus on it moves to the card's first action instead of dropping to the page.
// Does not own: when it is shown (WayfindingApp.tsx says the visitor has arrived) or what it does.
// Tests: tests/integration/route-card.test.tsx
import { useLayoutEffect, useRef, type ReactNode } from 'react';

export function GoButton({ disabled, onClick, children }: { disabled?: boolean; onClick?: () => void; children: ReactNode }) {
  const button = useRef<HTMLButtonElement>(null);
  // The cleanup of a layout effect runs while the button is still in the page, so this sees whether it holds the focus.
  useLayoutEffect(() => {
    const element = button.current;
    return () => { if (element && document.activeElement === element) element.closest('.rp-card')?.querySelector<HTMLElement>('.rp-row button:not(:disabled)')?.focus({ preventScroll: true }); };
  }, []);
  return <button ref={button} type="button" className="rp-btn rp-go" disabled={disabled} onClick={onClick}>{children}</button>;
}
