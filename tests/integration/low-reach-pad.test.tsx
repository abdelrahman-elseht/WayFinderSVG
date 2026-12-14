// @vitest-environment jsdom
// Ownership: the Low reach pad buttons (apps/web/components/low-reach/MapPad.tsx): one step per press, hold repeat, keyboard, reduced motion, home.
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MapPad } from '../../apps/web/components/low-reach/MapPad';
import { createPadBridge } from '../../apps/web/components/map-render/padBridge';
import { PAD_HOLD } from '../../apps/web/components/map-render/padModel';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });
function setup(reduced = false) {
  const bridge = createPadBridge(); const onHome = vi.fn();
  bridge.step = vi.fn(); bridge.hold = vi.fn(); bridge.release = vi.fn();
  render(<MapPad language="en" bridge={bridge} reduced={reduced} onHome={onHome} />);
  return { bridge, onHome };
}
const pointerDown = (element: Element) => fireEvent.pointerDown(element, { button: 0, pointerId: 1 });

describe('map pad', () => {
  it('a press makes one eased step, and the click that follows a pointer press adds nothing', () => {
    const { bridge } = setup();
    const up = screen.getByTestId('pad-up');
    pointerDown(up); fireEvent.pointerUp(up); fireEvent.click(up, { detail: 1 });
    expect(bridge.step).toHaveBeenCalledTimes(1); expect(bridge.step).toHaveBeenCalledWith('pan-up', false);
    expect(bridge.hold).not.toHaveBeenCalled();
  });
  it('a held button keeps moving after the hold delay and stops on release', () => {
    const { bridge } = setup();
    const zoom = screen.getByTestId('pad-zoom-in');
    pointerDown(zoom);
    act(() => { vi.advanceTimersByTime(PAD_HOLD.delayMs - 10); });
    expect(bridge.hold).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(20); });
    expect(bridge.hold).toHaveBeenCalledWith('zoom-in');
    fireEvent.pointerUp(zoom);
    expect(bridge.release).toHaveBeenCalled();
  });
  it('a quick tap never starts the hold', () => {
    const { bridge } = setup();
    const left = screen.getByTestId('pad-left');
    pointerDown(left); fireEvent.pointerUp(left);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(bridge.hold).not.toHaveBeenCalled();
  });
  it('the keyboard (a click with no pointer press) makes one step per press', () => {
    const { bridge } = setup();
    fireEvent.click(screen.getByTestId('pad-rotate-left'), { detail: 0 });
    fireEvent.click(screen.getByTestId('pad-rotate-left'), { detail: 0 });
    expect(bridge.step).toHaveBeenCalledTimes(2); expect(bridge.step).toHaveBeenLastCalledWith('rotate-left', false);
  });
  it('reduced motion: instant steps, repeated at an interval while held, never a continuous hold', () => {
    const { bridge } = setup(true);
    const right = screen.getByTestId('pad-right');
    pointerDown(right);
    expect(bridge.step).toHaveBeenCalledWith('pan-right', true);
    act(() => { vi.advanceTimersByTime(PAD_HOLD.delayMs + 700); });
    expect((bridge.step as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(2);
    expect(bridge.hold).not.toHaveBeenCalled();
    const count = (bridge.step as ReturnType<typeof vi.fn>).mock.calls.length;
    fireEvent.pointerUp(right);
    act(() => { vi.advanceTimersByTime(1000); });
    expect((bridge.step as ReturnType<typeof vi.fn>).mock.calls.length).toBe(count);
  });
  it('back to start view calls the app, not the camera bridge', () => {
    const { bridge, onHome } = setup();
    fireEvent.click(screen.getByTestId('pad-home'));
    expect(onHome).toHaveBeenCalledTimes(1); expect(bridge.step).not.toHaveBeenCalled();
  });
});
