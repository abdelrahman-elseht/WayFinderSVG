'use client';
// Owns: the WAI-ARIA tab strip of the CMS (Rooms / Floor colours / Kiosk settings): roles, aria-selected, roving tabindex and arrow/Home/End keys.
// Does not own: which panels exist or what is in them (CmsEditor.tsx). Panels stay mounted and are hidden with the `hidden` attribute there.
import type { KeyboardEvent, ReactNode } from 'react';
import { tabButtonId, tabPanelId, type CmsTabId } from './cms-tab-ids';


export function CmsTabs({ tabs, active, onSelect }: { tabs: { id: CmsTabId; label: ReactNode; badge?: ReactNode }[]; active: CmsTabId; onSelect: (id: CmsTabId) => void }) {
  function move(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = tabs.length - 1;
    const keys: Record<string, number> = { ArrowRight: index === last ? 0 : index + 1, ArrowLeft: index === 0 ? last : index - 1, Home: 0, End: last };
    if (!(event.key in keys)) return;
    event.preventDefault();
    const next = tabs[keys[event.key]].id;
    onSelect(next);
    document.getElementById(tabButtonId(next))?.focus();
  }
  return <div role="tablist" aria-label="Content studio sections / أقسام استوديو المحتوى" className="cms-tabs">
    {tabs.map((tab, index) => <button key={tab.id} type="button" role="tab" id={tabButtonId(tab.id)} aria-selected={active === tab.id} aria-controls={tabPanelId(tab.id)} tabIndex={active === tab.id ? 0 : -1} className="cms-tab" onClick={() => onSelect(tab.id)} onKeyDown={event => move(event, index)}>{tab.label}{tab.badge}</button>)}
  </div>;
}
