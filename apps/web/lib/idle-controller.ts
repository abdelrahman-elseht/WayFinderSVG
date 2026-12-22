// Owns: the idle rules of a screen (spec 004 section 5, D080): when the count starts, what restarts it, the last-seconds notice of an open route,
// and the moment the screen rests (full reset, then ads). `idleStep` is a pure state machine; `createIdleController` runs it on one timeout.
// Does not own: what a reset clears (WayfindingApp), the ad layer (components/ads), whether this page is a screen at all (the caller runs it only there),
// DOM listeners (the caller forwards input).
// Tests: tests/unit/idle-controller.test.ts

/** Default wait; a venue sets its own (`idleSeconds`, 10 to 120). */
export const DEFAULT_IDLE_MS = 20_000;
/** "More time" in the accessibility panel multiplies the wait. */
export const MORE_TIME_FACTOR = 3;
/** The last part of the wait in which an open route shows "Touch to keep your route" (P7). It never changes the timing. */
export const IDLE_NOTICE_MS = 5_000;

export const idleWaitMs = (idleSeconds: number, moreTime: boolean) => idleSeconds * 1000 * (moreTime ? MORE_TIME_FACTOR : 1);

/**
 * counting: waiting for the time to run out. notice: the same wait, in its last seconds, with a route open.
 * held: something is playing for the visitor, so no time runs. resting: the time ran out; stays until the next input.
 */
export type IdlePhase = 'counting' | 'notice' | 'held' | 'resting';

/** What the page is doing, as far as the idle rules care. */
export interface IdleActivity {
  /** A route or a sign video plays, or the floor-change notice shows: the count does not run. */
  playing: boolean;
  /** A route is on the map (paused or arrived): the last seconds show the notice. */
  routeOpen: boolean;
}

export interface IdleState extends IdleActivity {
  phase: IdlePhase;
  waitMs: number;
  /** When the current count started. */
  since: number;
}

export type IdleEvent =
  | { type: 'input' }
  | { type: 'tick' }
  | ({ type: 'activity' } & IdleActivity)
  | { type: 'wait'; waitMs: number };

export const idleStart = (waitMs: number, now: number, activity: IdleActivity = { playing: false, routeOpen: false }): IdleState =>
  settle({ ...activity, phase: 'counting', waitMs, since: now }, now);

const noticeAt = (state: IdleState) => state.since + Math.max(0, state.waitMs - IDLE_NOTICE_MS);
const restAt = (state: IdleState) => state.since + state.waitMs;

/** The phase that the clock gives a page that is not resting. */
function settle(state: IdleState, now: number): IdleState {
  const phase: IdlePhase = state.playing ? 'held' : now >= restAt(state) ? 'resting' : state.routeOpen && now >= noticeAt(state) ? 'notice' : 'counting';
  return phase === state.phase ? state : { ...state, phase };
}

/** The whole rule set. Returns the same object when nothing changed. */
export function idleStep(state: IdleState, event: IdleEvent, now: number): IdleState {
  switch (event.type) {
    case 'input':
      return settle({ ...state, phase: 'counting', since: now }, now);
    case 'tick':
      return state.phase === 'resting' ? state : settle(state, now);
    case 'activity': {
      if (event.playing === state.playing && event.routeOpen === state.routeOpen) return state;
      const next = { ...state, playing: event.playing, routeOpen: event.routeOpen };
      // The reset that follows resting closes the route: that must not start a new count. Only something that starts playing leaves the rest.
      if (state.phase === 'resting' && !event.playing) return next;
      // Arriving, or a route that appears complete at once (reduced motion), gives the visitor a whole wait.
      return settle({ ...next, phase: 'counting', since: now }, now);
    }
    case 'wait':
      if (event.waitMs === state.waitMs) return state;
      return state.phase === 'resting' ? { ...state, waitMs: event.waitMs } : settle({ ...state, waitMs: event.waitMs }, now);
  }
}

/** When the clock can next change the phase, or null when only an event can. */
export function idleNextAt(state: IdleState): number | null {
  if (state.phase === 'held' || state.phase === 'resting') return null;
  return state.phase === 'counting' && state.routeOpen ? noticeAt(state) : restAt(state);
}

export interface IdleControllerOptions {
  waitMs: number;
  activity?: IdleActivity;
  /** Called after each change of phase, never for plain input while counting. */
  onPhase: (phase: IdlePhase, previous: IdlePhase) => void;
  /** Monotonic by default: a corrected wall clock must not end a visitor's route. */
  now?: () => number;
}
export interface IdleController {
  /** Any pointer, touch, wheel or key input. O(1) while counting: no timer calls and no callback. */
  input(): void;
  setActivity(activity: IdleActivity): void;
  setWait(waitMs: number): void;
  phase(): IdlePhase;
  stop(): void;
}

/** One timeout at a time. Input only moves `since`; the timeout that was already set wakes early and re-arms for what is left. */
export function createIdleController({ waitMs, activity, onPhase, now = () => performance.now() }: IdleControllerOptions): IdleController {
  let state = idleStart(waitMs, now(), activity);
  let handle: ReturnType<typeof setTimeout> | undefined;
  let dueAt: number | null = null;
  let stopped = false;
  const disarm = () => { if (handle !== undefined) clearTimeout(handle); handle = undefined; dueAt = null; };
  const arm = () => {
    const at = idleNextAt(state);
    if (at === null) { disarm(); return; }
    if (dueAt !== null && dueAt <= at) return;
    disarm(); dueAt = at;
    handle = setTimeout(() => { handle = undefined; dueAt = null; send({ type: 'tick' }); }, Math.max(0, Math.ceil(at - now())));
  };
  const send = (event: IdleEvent) => {
    if (stopped) return;
    const previous = state.phase;
    state = idleStep(state, event, now());
    arm();
    if (state.phase !== previous) onPhase(state.phase, previous);
  };
  arm();
  return {
    input: () => send({ type: 'input' }),
    setActivity: next => send({ type: 'activity', playing: next.playing, routeOpen: next.routeOpen }),
    setWait: next => send({ type: 'wait', waitMs: next }),
    phase: () => state.phase,
    stop: () => { stopped = true; disarm(); },
  };
}
