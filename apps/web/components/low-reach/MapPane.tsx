'use client';
// Owns: the Map section of the Low reach strip (D036): the map pad, room stepping and the floor switch, side by side.
// Does not own: the pad's camera work (../map-render/PadCamera.tsx), stepping state (useLowReach.ts), floor changes (WayfindingApp.tsx) or the look (low-reach.css).
import type { Language } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import type { PadBridge } from '../map-render/padBridge';
import { MapPad, RoomStepper } from './MapPad';

export function MapPane({ language, bridge, reduced, onHome, highlightName, canStep, stepReason, onPrevious, onNext, onSelect, floors, floorId, onFloor }: {
  language: Language; bridge: PadBridge; reduced: boolean; onHome: () => void;
  highlightName: string | null; canStep: boolean; stepReason?: string | null; onPrevious: () => void; onNext: () => void; onSelect: () => void;
  floors: { id: string; name: string }[]; floorId: string; onFloor: (id: string) => void;
}) {
  return <div className="lr-map">
    <MapPad language={language} bridge={bridge} reduced={reduced} onHome={onHome} />
    <RoomStepper language={language} highlightName={highlightName} canStep={canStep} stepReason={stepReason} onPrevious={onPrevious} onNext={onNext} onSelect={onSelect} />
    {floors.length > 1 && <div className="lr-floors" role="group" aria-label={t(language, 'lrFloors')} data-testid="lr-floors">
      {floors.map(floor => <button key={floor.id} type="button" className="lr-btn lr-floor" aria-pressed={floor.id === floorId} data-on={floor.id === floorId} data-testid={`lr-floor-${floor.id}`} onClick={() => onFloor(floor.id)}><span>{floor.name}</span><small dir="ltr">{floor.id}</small></button>)}
    </div>}
  </div>;
}
