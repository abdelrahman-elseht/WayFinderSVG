// Owns: the small idle state shared outside ScreenIdle: the phase, for the line beside the route, and holds, for a video a visitor started.
// Does not own: the rules (lib/idle-controller.ts) or running them (ScreenIdle.tsx).
import { useEffect, useSyncExternalStore } from 'react';
import type { IdlePhase } from '../../lib/idle-controller';

let phase: IdlePhase = 'counting'; let holds = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(listener => listener());
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

export function setIdlePhase(next: IdlePhase) { if (next !== phase) { phase = next; emit(); } }
export const useIdleNotice = () => useSyncExternalStore(subscribe, () => phase === 'notice', () => false);
export const useIdleHeld = () => useSyncExternalStore(subscribe, () => holds > 0, () => false);
/** The screen does not reset while `on` is true, for example while a sign-language video plays. */
export function useIdleHold(on: boolean) {
  useEffect(() => { if (!on) return; holds += 1; emit(); return () => { holds -= 1; emit(); }; }, [on]);
}
