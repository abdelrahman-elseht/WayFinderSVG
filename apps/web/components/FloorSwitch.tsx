'use client';
// Owns: the floor switcher: the current floor name over a transparent native <select> (keyboard and touch use the platform list), placed by the
// parent in the map's bottom row (D049; it used to sit in the header). Labels and test ids are unchanged (floor-name, floor-select).
// Does not own: which floors exist or what a change does (WayfindingApp passes them), the placement and look (.map-floor-switch in app/kiosk.css).
// Tests: tests/integration/kiosk-layout.test.tsx, tests/e2e/floor-picker.qa.spec.ts
import { ChevronDown, Layers } from 'lucide-react';
import type { Language } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import { SignLabel } from './a11y/AltText';

export interface FloorSwitchOption { id: string; name: string }

export function FloorSwitch({ language, floors, floorId, activeName, onChange }: { language: Language; floors: readonly FloorSwitchOption[]; floorId: string; activeName: string; onChange: (floorId: string) => void }) {
  return <label className="floor-select map-floor-switch"><Layers size={18} aria-hidden="true" /><span className="floor-select-name" data-testid="floor-name"><SignLabel text={activeName} language={language} /></span><span className="sr-only">{t(language, 'floor')}</span>
    <select aria-label={t(language, 'floor')} value={floorId} onChange={event => onChange(event.target.value)} data-testid="floor-select">{floors.map(option => <option key={option.id} value={option.id}>{option.name} · {option.id}</option>)}</select>
    <ChevronDown size={15} aria-hidden="true" /></label>;
}
