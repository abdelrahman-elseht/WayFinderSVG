'use client';
// Owns: the menu of the CMS pages as a WAI-ARIA vertical tab list: roles, aria-selected, roving tabindex and arrow/Home/End keys; groups stand apart.
// Does not own: which panels exist or what is in them (CmsEditor.tsx). Panels stay mounted and are hidden with the `hidden` attribute there.
import type { KeyboardEvent, ReactNode } from 'react';
import { tabButtonId, tabPanelId, type CmsTabId } from './cms-tab-ids';

export function CmsTabs({ label, tabs, active, onSelect }: { label: string; tabs: { id: CmsTabId; label: ReactNode; badge?: ReactNode; /** Starts a new group. */ gap?: boolean }[]; active: CmsTabId; onSelect: (id: CmsTabId) => void }) {
  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = tabs.length - 1;
    const down = index === last ? 0 : index + 1; const up = index === 0 ? last : index - 1;
    const keys: Record<string, number> = { ArrowDown: down, ArrowUp: up, ArrowRight: down, ArrowLeft: up, Home: 0, End: last };
    if (!(event.key in keys)) return;
    event.preventDefault();
    const next = tabs[keys[event.key]].id;
    onSelect(next);
    document.getElementById(tabButtonId(next))?.focus();
  }
  return <div role="tablist" aria-label={label} aria-orientation="vertical" className="cms-tabs">
    {tabs.map((tab, index) => <button key={tab.id} type="button" role="tab" id={tabButtonId(tab.id)} aria-selected={active === tab.id} aria-controls={tabPanelId(tab.id)} tabIndex={active === tab.id ? 0 : -1} className="cms-tab" data-gap={tab.gap || undefined} onClick={() => onSelect(tab.id)} onKeyDown={event => move(event, index)}>{tab.label}{tab.badge}</button>)}
  </div>;
}
