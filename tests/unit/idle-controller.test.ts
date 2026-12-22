import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_IDLE_MS, IDLE_NOTICE_MS, createIdleController, idleNextAt, idleStart, idleStep, idleWaitMs, type IdleActivity, type IdlePhase } from '../../apps/web/lib/idle-controller';

const browsing: IdleActivity = { playing: false, routeOpen: false };
const playing: IdleActivity = { playing: true, routeOpen: true };
const arrived: IdleActivity = { playing: false, routeOpen: true };
const paused = arrived;

describe('idle rules (pure)', () => {
  it('waits idleSeconds, and three times that with "more time" (rule 5)', () => {
    expect(DEFAULT_IDLE_MS).toBe(20_000);
    expect(idleWaitMs(20, false)).toBe(20_000);
    expect(idleWaitMs(20, true)).toBe(60_000);
    expect(idleWaitMs(120, true)).toBe(360_000);
  });
  it('returns the same state when nothing changes, so callers can skip work', () => {
    const state = idleStart(20_000, 0, arrived);
    expect(idleStep(state, { type: 'tick' }, 10_000)).toBe(state);
    expect(idleStep(state, { type: 'activity', ...arrived }, 10_000)).toBe(state);
    expect(idleStep(state, { type: 'wait', waitMs: 20_000 }, 10_000)).toBe(state);
  });
  it('says when the clock matters next, and never while held or resting', () => {
    expect(idleNextAt(idleStart(20_000, 100, browsing))).toBe(20_100);
    expect(idleNextAt(idleStart(20_000, 100, arrived))).toBe(15_100);
    expect(idleNextAt(idleStart(20_000, 100, playing))).toBeNull();
    expect(idleNextAt(idleStep(idleStart(20_000, 0, browsing), { type: 'tick' }, 20_000))).toBeNull();
  });
});

describe('idle controller (fake clock)', () => {
  let phases: IdlePhase[] = [];
  const make = (activity: IdleActivity = browsing, waitMs = 20_000) => createIdleController({ waitMs, activity, onPhase: phase => { phases.push(phase); }, now: Date.now });
  const pass = (ms: number) => vi.advanceTimersByTime(ms);
  beforeEach(() => { phases = []; vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('rule 1: a playing route never expires, and the count starts on arrival', () => {
    const idle = make(playing);
    pass(10 * 60_000);
    expect(phases).toEqual([]); expect(idle.phase()).toBe('held'); expect(vi.getTimerCount()).toBe(0);
    idle.setActivity(arrived);
    pass(19_999); expect(phases).not.toContain('resting');
    pass(1); expect(phases.at(-1)).toBe('resting');
  });
  it('rule 1: a route that is complete at once (reduced motion) gets a whole wait from then', () => {
    const idle = make();
    pass(18_000); idle.setActivity(arrived);
    pass(19_999); expect(idle.phase()).toBe('notice');
    pass(1); expect(idle.phase()).toBe('resting');
  });
  it('rule 2: with no route it counts from the last input, with no notice', () => {
    const idle = make();
    pass(12_000); idle.input();
    pass(19_999); expect(phases).toEqual([]);
    pass(1); expect(phases).toEqual(['resting']);
  });
  it('rule 2: a paused route counts from the input that paused it', () => {
    const idle = make(playing);
    pass(30_000); idle.input(); idle.setActivity(paused);
    pass(20_000); expect(phases).toEqual(['counting', 'notice', 'resting']);
  });
  it('rule 3: input at 19 s gives a new 20 s, however often it happens', () => {
    const idle = make(arrived);
    for (let i = 0; i < 5; i += 1) { pass(19_000); expect(idle.phase()).toBe('notice'); idle.input(); expect(idle.phase()).toBe('counting'); }
    pass(19_999); expect(idle.phase()).toBe('notice');
    pass(1); expect(idle.phase()).toBe('resting');
  });
  it('rule 3: continuous input sets no new timers and calls nothing back', () => {
    const idle = make(); const set = vi.spyOn(globalThis, 'setTimeout');
    for (let i = 0; i < 1000; i += 1) idle.input();
    expect(set).not.toHaveBeenCalled(); expect(phases).toEqual([]); expect(vi.getTimerCount()).toBe(1);
    set.mockRestore();
  });
  it('rule 4: the notice covers exactly the last 5 seconds of an open route and goes at the first touch', () => {
    const idle = make(arrived);
    pass(20_000 - IDLE_NOTICE_MS - 1); expect(phases).toEqual([]);
    pass(1); expect(phases).toEqual(['notice']);
    idle.input(); expect(phases).toEqual(['notice', 'counting']);
  });
  it('rule 5: turning "more time" on extends the count that is already running', () => {
    const idle = make(arrived);
    pass(16_000); expect(idle.phase()).toBe('notice');
    idle.setWait(idleWaitMs(20, true)); expect(idle.phase()).toBe('counting');
    pass(43_999); expect(idle.phase()).toBe('notice');
    pass(1); expect(idle.phase()).toBe('resting');
  });
  it('a shorter wait published by the CMS applies at once', () => {
    const idle = make();
    pass(15_000); idle.setWait(10_000);
    expect(idle.phase()).toBe('resting');
  });
  it('rests until input: the reset closing the route does not start a new count', () => {
    const idle = make(arrived);
    pass(20_000); idle.setActivity(browsing);
    pass(60 * 60_000); expect(phases).toEqual(['notice', 'resting']); expect(vi.getTimerCount()).toBe(0);
    idle.input(); expect(idle.phase()).toBe('counting');
    pass(20_000); expect(idle.phase()).toBe('resting');
  });
  it('stop() ends it for good', () => {
    const idle = make();
    idle.stop(); idle.input(); idle.setActivity(playing); pass(60_000);
    expect(phases).toEqual([]); expect(vi.getTimerCount()).toBe(0);
  });
});
