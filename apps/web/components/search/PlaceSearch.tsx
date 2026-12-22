'use client';
// Owns: the search field at the top of the map ("Where would you like to go?" with "All places") and the opening and closing of the panel under it:
// Escape, the close button and a tap on the map close it, and the keyboard goes back to the field; opening by the field puts it in the search box.
// Does not own: what the panel lists (PlacePanel.tsx), whether it is open (WayfindingApp.tsx, so a chosen place or a reset can close it).
// Tests: tests/integration/main-screen.test.tsx
import { useEffect, useRef, type ReactNode } from 'react';
import { List, Search } from 'lucide-react';
import type { Language } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import './search.css';

export function PlaceSearch({ language, title, open, docked, onOpen, onClose, children }: {
  language: Language; /** The question in the field, also the page's heading. */ title: string; open: boolean; /** A route's directions are showing: the panel stands at the start side, so the map stays in view. */ docked: boolean; onOpen: () => void; onClose: () => void;
  /** The panel; it gets the close that gives the focus back. */ children: (close: () => void) => ReactNode;
}) {
  const field = useRef<HTMLButtonElement>(null); const layer = useRef<HTMLDivElement>(null);
  const wants = useRef<'box' | 'field' | null>(null);
  const openByField = () => { wants.current = 'box'; onOpen(); };
  const close = () => { wants.current = 'field'; onClose(); };
  useEffect(() => {
    if (open && wants.current === 'box') { wants.current = null; layer.current?.querySelector<HTMLInputElement>('input[type="search"]')?.focus({ preventScroll: true }); }
    if (!open && wants.current === 'field') { wants.current = null; field.current?.focus({ preventScroll: true }); }
    // Closed by something else (a chosen place, a reset): the keyboard must not stay in the hidden panel; it goes back to the field.
    else if (!open && layer.current?.querySelector('.place-panel')?.contains(document.activeElement)) field.current?.focus({ preventScroll: true });
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const key = (event: KeyboardEvent) => {
      // A dialog over the page takes its own Escape.
      if (event.key !== 'Escape' || event.defaultPrevented || (event.target as Element | null)?.closest?.('[aria-modal="true"]')) return;
      event.preventDefault(); close();
    };
    const tap = (event: Event) => { if ((event.target as Element | null)?.closest?.('[data-testid="floor-map"]')) close(); };
    document.addEventListener('keydown', key); document.addEventListener('pointerdown', tap, true);
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('pointerdown', tap, true); };
  });
  return <div ref={layer} className="search-layer" data-open={open ? '' : undefined} data-docked={docked ? '' : undefined}>
    <h1 className="sr-only">{title}</h1>
    <div className="search-bar">
      <button ref={field} type="button" className="search-open" aria-expanded={open} aria-controls="directory" data-testid="search-open" onClick={openByField}><Search aria-hidden="true" /><span>{title}</span></button>
      <button type="button" className="search-all" aria-expanded={open} aria-controls="directory" data-testid="all-places" onClick={openByField}><List aria-hidden="true" /><span>{t(language, 'allPlaces')}</span></button>
    </div>
    {children(close)}
  </div>;
}
