'use client';
// Owns: the floor selector at the top of the side panel's Browse tab (D061): one segmented button per floor, pressed = the shown floor. It calls the
// same floor change as the map's FloorSwitch, so both always show the same floor (one floorId state in WayfindingApp).
// Does not own: what a floor change does (WayfindingApp.changeFloor), which floors exist (the app passes them) or the map's own switch (FloorSwitch.tsx).
// Tests: tests/integration/listing-and-floors.test.tsx
import type { Language } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';

export interface BrowseFloorOption { id: string; name: string }

export function BrowseFloors({ language, floors, floorId, onChange }: { language: Language; floors: readonly BrowseFloorOption[]; floorId: string; onChange: (floorId: string) => void }) {
  if (floors.length < 2) return null;
  return <div className="browse-floors" role="group" aria-label={t(language, 'floor')} data-testid="browse-floors">
    {floors.map(floor => <button key={floor.id} type="button" className="browse-floor" aria-pressed={floor.id === floorId} data-testid={`browse-floor-${floor.id}`} onClick={() => onChange(floor.id)}>
      <span>{floor.name}</span><small dir="ltr">{floor.id}</small>
    </button>)}
  </div>;
}
