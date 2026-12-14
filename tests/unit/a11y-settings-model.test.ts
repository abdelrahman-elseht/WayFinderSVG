import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_A11Y, TEXT_SCALES, activeCount, activeOptions, createIdleTimer, idleTimings, rootAttributes, sanitizeA11y, IDLE_MS, IDLE_WARN_MS, EXTENDED_FACTOR } from '../../apps/web/components/a11y/settings-model';

describe('a11y settings model', () => {
  it('has the documented defaults and no active option', () => {
    expect(DEFAULT_A11Y).toMatchObject({ textSize: 0, contrast: 'default', colour: 'default', captions: true, voiceMuted: false, speechRate: 'normal', focusMask: false });
    expect(activeCount(DEFAULT_A11Y)).toBe(0);
    expect(rootAttributes(DEFAULT_A11Y)).toEqual({});
  });
  it('offers at least four text steps', () => { expect(TEXT_SCALES.length).toBeGreaterThanOrEqual(4); expect(TEXT_SCALES[0]).toBe(1); });
  it('falls back to defaults for invalid stored values', () => {
    expect(sanitizeA11y(null)).toEqual(DEFAULT_A11Y);
    expect(sanitizeA11y('x')).toEqual(DEFAULT_A11Y);
    expect(sanitizeA11y({ textSize: 99, contrast: 'neon', colour: 3, focusMask: 'yes', speechRate: 'warp', captionSize: -1 })).toEqual(DEFAULT_A11Y);
    expect(sanitizeA11y({ textSize: 3, contrast: 'dark', captions: false })).toMatchObject({ textSize: 3, contrast: 'dark', captions: false });
  });
  it('counts only options that differ, and ignores sub-options of an option that is off', () => {
    expect(activeOptions({ ...DEFAULT_A11Y, maskHeight: 2 })).toEqual([]);
    expect(activeOptions({ ...DEFAULT_A11Y, dyslexiaFont: true })).toEqual([]);
    expect(activeCount({ ...DEFAULT_A11Y, focusMask: true, maskHeight: 2, contrast: 'high', captions: false })).toBe(4);
  });
  it('writes one root attribute per active option and none for defaults', () => {
    const attrs = rootAttributes({ ...DEFAULT_A11Y, textSize: 4, contrast: 'yellow', colour: 'monochrome', dyslexia: true, dyslexiaFont: true, simplified: true, highlightStep: true, captionSize: 2, reducedMotion: true, largeTargets: true, reachMode: true });
    expect(attrs).toEqual({ 'data-a11y': 'on', 'data-a11y-text': '4', 'data-a11y-contrast': 'yellow', 'data-a11y-colour': 'monochrome', 'data-a11y-dyslexia': 'font', 'data-a11y-simplified': 'on', 'data-a11y-highlight': 'on', 'data-a11y-caption': '2', 'data-a11y-motion': 'reduced', 'data-a11y-targets': 'large', 'data-a11y-reach': 'on' });
  });
  it('low reach is a plain stored option: default off, sanitised, counted, one root attribute', () => {
    expect(DEFAULT_A11Y.lowReach).toBe(false);
    expect(sanitizeA11y({ lowReach: 'yes' }).lowReach).toBe(false);
    expect(sanitizeA11y({ lowReach: true }).lowReach).toBe(true);
    expect(activeOptions({ ...DEFAULT_A11Y, lowReach: true })).toEqual(['lowReach']);
    expect(rootAttributes({ ...DEFAULT_A11Y, lowReach: true })).toEqual({ 'data-a11y': 'on', 'data-a11y-low-reach': 'on' });
  });
  it('extended timeouts multiply the idle time and lengthen the warning', () => {
    expect(idleTimings(false)).toEqual({ idleMs: IDLE_MS, warnMs: IDLE_WARN_MS });
    expect(idleTimings(true).idleMs).toBe(IDLE_MS * EXTENDED_FACTOR);
    expect(idleTimings(true).warnMs).toBeGreaterThan(IDLE_WARN_MS);
  });
});

describe('idle timer', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(0); });
  afterEach(() => { vi.useRealTimers(); });
  const make = () => { const onWarn = vi.fn(), onExpire = vi.fn(); const timer = createIdleTimer({ idleMs: 1000, warnMs: 400, onWarn, onExpire }); return { timer, onWarn, onExpire }; };

  it('warns after the idle time, then expires after the warning time', () => {
    const { onWarn, onExpire, timer } = make();
    vi.advanceTimersByTime(999); expect(onWarn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1); expect(onWarn).toHaveBeenCalledWith(1400); expect(timer.state()).toBe('warning');
    vi.advanceTimersByTime(399); expect(onExpire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1); expect(onExpire).toHaveBeenCalledTimes(1); expect(timer.state()).toBe('stopped');
  });
  it('activity pushes the warning back without creating timers', () => {
    const { onWarn, timer } = make();
    const before = vi.getTimerCount();
    vi.advanceTimersByTime(600); timer.activity(); expect(vi.getTimerCount()).toBe(before);
    vi.advanceTimersByTime(600); expect(onWarn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(400); expect(onWarn).toHaveBeenCalledTimes(1);
  });
  it('"I am still here" cancels the expiry and starts a fresh idle period', () => {
    const { onWarn, onExpire, timer } = make();
    vi.advanceTimersByTime(1000); expect(onWarn).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(300); timer.stayHere(); expect(timer.state()).toBe('active');
    vi.advanceTimersByTime(1000); expect(onExpire).not.toHaveBeenCalled(); expect(onWarn).toHaveBeenCalledTimes(2);
  });
  it('activity during the warning does not dismiss it', () => {
    const { onExpire, timer } = make();
    vi.advanceTimersByTime(1000); timer.activity(); vi.advanceTimersByTime(400);
    expect(onExpire).toHaveBeenCalledTimes(1);
  });
  it('stop clears every timer', () => {
    const { timer, onWarn } = make(); timer.stop();
    expect(vi.getTimerCount()).toBe(0); vi.advanceTimersByTime(5000); expect(onWarn).not.toHaveBeenCalled();
  });
});
