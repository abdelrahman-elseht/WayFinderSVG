'use client';
// Owns: the floor choice inside the search field: a button that opens a list ("All floors" first, then the floors), moved through by arrows, Home
// and End; Enter or a press chooses; Escape closes the list alone and gives the focus back to the button.
// Does not own: what the choice filters (PlacePanel.tsx). It never changes the map's floor (that is ../FloorSwitch.tsx).
// Tests: tests/integration/place-panel.test.tsx
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown, Layers } from 'lucide-react';
import type { Language } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';

export const ALL_FLOORS = 'all';

export function FloorDropdown({ language, floors, value, onChange }: { language: Language; floors: readonly { id: string; name: string }[]; value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null); const button = useRef<HTMLButtonElement>(null); const list = useRef<HTMLUListElement>(null);
  const choices = [{ id: ALL_FLOORS, name: t(language, 'allFloors') }, ...floors];
  const current = choices.find(item => item.id === value) ?? choices[0];
  useEffect(() => {
    if (!open) return;
    list.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true });
    const away = (event: Event) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [open]);
  const close = () => { setOpen(false); button.current?.focus({ preventScroll: true }); };
  const choose = (id: string) => { onChange(id); close(); };
  function key(event: KeyboardEvent<HTMLUListElement>) {
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="option"]')]; const at = items.indexOf(document.activeElement as HTMLElement);
    const next = event.key === 'ArrowDown' ? (at + 1) % items.length : event.key === 'ArrowUp' ? (at - 1 + items.length) % items.length : event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : null;
    if (next !== null) { event.preventDefault(); items[next].focus(); return; }
    // The panel's own Escape stays for the next press.
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); }
    else if ((event.key === 'Enter' || event.key === ' ') && at >= 0) { event.preventDefault(); choose(choices[at].id); }
    else if (event.key === 'Tab') setOpen(false);
  }
  return <div ref={root} className="floor-drop">
    <button ref={button} type="button" className="floor-drop-button" aria-haspopup="listbox" aria-expanded={open} aria-label={`${t(language, 'floor')}: ${current.name}`} data-testid="panel-floor" onClick={() => setOpen(now => !now)}
      onKeyDown={event => { if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setOpen(true); } }}>
      <Layers aria-hidden="true" /><span>{current.name}</span><ChevronDown className="floor-drop-arrow" aria-hidden="true" />
    </button>
    {open && <ul ref={list} className="floor-drop-list" role="listbox" aria-label={t(language, 'floor')} onKeyDown={key}>
      {choices.map(item => <li key={item.id} role="option" tabIndex={-1} aria-selected={item.id === current.id} data-floor={item.id} onClick={() => choose(item.id)}><span>{item.name}</span>{item.id === current.id && <Check aria-hidden="true" />}</li>)}
    </ul>}
  </div>;
}
