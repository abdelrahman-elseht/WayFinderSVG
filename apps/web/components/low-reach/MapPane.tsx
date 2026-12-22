'use client';
// Owns: the Map section of the Low reach strip (D036): the map pad and room stepping, side by side. The floor buttons moved to the Rooms section (D061).
// Does not own: the pad's camera work (../map-render/PadCamera.tsx), stepping state (useLowReach.ts), floor changes (WayfindingApp.tsx) or the look (low-reach.css).
import type { Language } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import { roomCount } from './RoomsPane';
import { X } from 'lucide-react';
import type { PadBridge } from '../map-render/padBridge';
import { MapPad, RoomStepper } from './MapPad';

export function MapPane({ language, bridge, reduced, onHome, highlightName, canStep, stepReason, onPrevious, onNext, onSelect, search }: {
  language: Language; bridge: PadBridge; reduced: boolean; onHome: () => void;
  highlightName: string | null; canStep: boolean; stepReason?: string | null; onPrevious: () => void; onNext: () => void; onSelect: () => void;
  /** A search typed in the Rooms section also limits what stepping walks through, so this section says so. */ search?: { query: string; rooms: number; onClear: () => void } | null;
}) {
  return <div className="lr-map">
    <MapPad language={language} bridge={bridge} reduced={reduced} onHome={onHome} />
    {search && <div className="lr-search-limit" data-testid="step-search-limit"><p>{t(language, 'lrStepSearch').replace('{q}', () => search.query).replace('{n}', () => roomCount(language, search.rooms))}</p><button type="button" className="lr-btn" onClick={search.onClear}><X className="lr-icon" aria-hidden="true" /><span>{t(language, 'clearSearch')}</span></button></div>}
    <RoomStepper language={language} highlightName={highlightName} canStep={canStep} stepReason={stepReason} onPrevious={onPrevious} onNext={onNext} onSelect={onSelect} />
  </div>;
}
