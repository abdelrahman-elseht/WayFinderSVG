'use client';
// Owns: the floor switch in the map's bottom row (D049): one button per floor, the shown one pressed. The visible word is the floor's short name, the
// accessible name the whole one.
// Does not own: what a floor change does (WayfindingApp passes it), which floors exist, the placement and look (components/search/search.css).
// Tests: tests/integration/kiosk-layout.test.tsx, tests/e2e/floor-picker.qa.spec.ts
import type { Language } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import { SignLabel } from './a11y/AltText';

export interface FloorSwitchOption { id: string; name: string }
/** "Ground Floor" reads "Ground", "الدور الأرضي" reads "الأرضي"; any other name stays whole. */
export const shortFloorName = (name: string) => name.replace(/\s+floor$/i, '').replace(/^(الدور|الطابق)\s+/, '');

/** The narrow screen's upright switch (D-academy-6): "G" for the ground floor, the number for the others. Ids of another form keep the short name. */
export const floorCode = (id: string, name: string) => id === 'GF' ? 'G' : /^0\d$/.test(id) ? String(Number(id)) : shortFloorName(name);

export function FloorSwitch({ language, floors, floorId, onChange }: { language: Language; floors: readonly FloorSwitchOption[]; floorId: string; onChange: (floorId: string) => void }) {
  return <div className="map-floor-switch" role="group" aria-label={t(language, 'floor')} data-testid="floor-switch">
    {floors.map(floor => <button key={floor.id} type="button" className="floor-choice" aria-label={floor.name} aria-pressed={floor.id === floorId} data-short={floorCode(floor.id, floor.name)} data-testid={`floor-${floor.id}`} onClick={() => { if (floor.id !== floorId) onChange(floor.id); }}><SignLabel text={shortFloorName(floor.name)} language={language} /></button>)}
  </div>;
}
