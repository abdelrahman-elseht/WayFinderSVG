'use client';
// Owns: the Map section of the Low reach strip (D036): the map pad and room stepping, side by side. The floor buttons moved to the Rooms section (D061).
// Does not own: the pad's camera work (../map-render/PadCamera.tsx), stepping state (useLowReach.ts), floor changes (WayfindingApp.tsx) or the look (low-reach.css).
import type { Language } from '@wayfinding/map-engine';
import type { PadBridge } from '../map-render/padBridge';
import { MapPad, RoomStepper } from './MapPad';

export function MapPane({ language, bridge, reduced, onHome, highlightName, canStep, stepReason, onPrevious, onNext, onSelect }: {
  language: Language; bridge: PadBridge; reduced: boolean; onHome: () => void;
  highlightName: string | null; canStep: boolean; stepReason?: string | null; onPrevious: () => void; onNext: () => void; onSelect: () => void;
}) {
  return <div className="lr-map">
    <MapPad language={language} bridge={bridge} reduced={reduced} onHome={onHome} />
    <RoomStepper language={language} highlightName={highlightName} canStep={canStep} stepReason={stepReason} onPrevious={onPrevious} onNext={onNext} onSelect={onSelect} />
  </div>;
}
