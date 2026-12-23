'use client';
// Owns: the map pad and room stepper buttons of the Low reach strip (D036): pan up/down/left/right, zoom in/out, turn left/right and back to the
// start view (rows: turn and arrows, closer and further, whole map; D167), and Previous room / Next room / Select. A pad press makes one eased step (or an instant one under reduced motion), and a
// button held down keeps moving smoothly (reduced motion: repeated instant steps). Keyboard Enter/Space is one step per press.
// Does not own: moving the camera (../map-render/PadCamera.tsx through the PadBridge), room order (../../lib/room-stepping.ts), the highlight state
// (useLowReach.ts) or the look (low-reach.css). No React state per press or per frame.
import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, LocateFixed, Minus, Plus, RotateCcw, RotateCw, SkipBack, SkipForward, Check } from 'lucide-react';
import type { Language } from '@wayfinding/map-engine';
import { t } from '@wayfinding/i18n';
import type { PadBridge } from '../map-render/padBridge';
import { PAD_HOLD, type PadCommand } from '../map-render/padModel';

type Cell = { command: PadCommand | 'home'; label: string; /** The words are on the button; the arrows speak for themselves. */ word?: boolean; icon: LucideIcon; testId: string };
const cells = (language: Language): Cell[] => [
  { command: 'rotate-left', label: t(language, 'lrTurnLeft'), word: true, icon: RotateCcw, testId: 'pad-rotate-left' },
  { command: 'pan-up', label: t(language, 'lrPanUp'), icon: ChevronUp, testId: 'pad-up' },
  { command: 'rotate-right', label: t(language, 'lrTurnRight'), word: true, icon: RotateCw, testId: 'pad-rotate-right' },
  { command: 'pan-left', label: t(language, 'lrPanLeft'), icon: ChevronLeft, testId: 'pad-left' },
  { command: 'pan-down', label: t(language, 'lrPanDown'), icon: ChevronDown, testId: 'pad-down' },
  { command: 'pan-right', label: t(language, 'lrPanRight'), icon: ChevronRight, testId: 'pad-right' },
  { command: 'zoom-in', label: t(language, 'lrCloser'), word: true, icon: Plus, testId: 'pad-zoom-in' },
  { command: 'zoom-out', label: t(language, 'lrFurther'), word: true, icon: Minus, testId: 'pad-zoom-out' },
  { command: 'home', label: t(language, 'wholeMap'), word: true, icon: LocateFixed, testId: 'pad-home' },
];

function PadButton({ cell, bridge, reduced, onHome }: { cell: Cell; bridge: PadBridge; reduced: boolean; onHome: () => void }) {
  const delay = useRef<number | null>(null);
  const repeat = useRef<number | null>(null);
  const stop = () => {
    if (delay.current !== null) window.clearTimeout(delay.current);
    if (repeat.current !== null) window.clearInterval(repeat.current);
    delay.current = null; repeat.current = null; bridge.release();
  };
  const command = cell.command;
  const down = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (command === 'home' || event.button > 0) return;
    stop();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    bridge.step(command, reduced);
    delay.current = window.setTimeout(() => {
      if (reduced) repeat.current = window.setInterval(() => bridge.step(command, true), 220);
      else bridge.hold(command);
    }, PAD_HOLD.delayMs);
  };
  return <button type="button" className="lr-btn lr-pad-btn" data-testid={cell.testId} aria-label={cell.word ? undefined : cell.label} title={cell.word ? undefined : cell.label}
    onPointerDown={down} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onContextMenu={event => event.preventDefault()}
    // A click with no pointer press (detail 0) is the keyboard: one step. A pointer click was already handled on pointerdown.
    onClick={event => { if (command === 'home') onHome(); else if (event.detail === 0) bridge.step(command, reduced); }}>
    <cell.icon className="lr-icon" strokeWidth={2.5} aria-hidden="true" />{cell.word && <span>{cell.label}</span>}
  </button>;
}

export function MapPad({ language, bridge, reduced, onHome }: { language: Language; bridge: PadBridge; reduced: boolean; onHome: () => void }) {
  return <div className="lr-pad" role="group" aria-label={t(language, 'lrMapPad')} data-testid="map-pad">
    {cells(language).map(cell => <PadButton key={cell.testId} cell={cell} bridge={bridge} reduced={reduced} onHome={onHome} />)}
  </div>;
}

export function RoomStepper({ language, highlightName, canStep, stepReason, onPrevious, onNext, onSelect }: {
  language: Language; highlightName: string | null; canStep: boolean; /** Why stepping is disabled (shown and linked to the disabled buttons). */ stepReason?: string | null; onPrevious: () => void; onNext: () => void; onSelect: () => void;
}) {
  return <div className="lr-stepper" role="group" aria-label={t(language, 'lrStepper')} data-testid="room-stepper">
    <p className="lr-step-readout" id="lr-step-readout" data-testid="step-readout">{highlightName ?? (canStep ? t(language, 'lrNoHighlight') : stepReason ?? t(language, 'lrNoRoomsToStep'))}</p>
    <div className="lr-step-buttons">
      <button type="button" className="lr-btn" disabled={!canStep} aria-describedby={canStep ? undefined : 'lr-step-readout'} onClick={onPrevious} data-testid="step-previous"><SkipBack className="lr-icon" aria-hidden="true" /><span>{t(language, 'lrPrevRoom')}</span></button>
      <button type="button" className="lr-btn" disabled={!canStep} aria-describedby={canStep ? undefined : 'lr-step-readout'} onClick={onNext} data-testid="step-next"><SkipForward className="lr-icon" aria-hidden="true" /><span>{t(language, 'lrNextRoom')}</span></button>
      <button type="button" className="lr-btn lr-primary" disabled={!highlightName} onClick={onSelect} data-testid="step-select"><Check className="lr-icon" aria-hidden="true" /><span>{t(language, 'lrSelectRoom')}</span></button>
    </div>
  </div>;
}
