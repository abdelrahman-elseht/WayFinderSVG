// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RouteScrubber, type ScrubberHandle } from '../../apps/web/components/RouteScrubber';
import type { RoutePlaybackPart } from '../../apps/web/components/routePlayback';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const parts: RoutePlaybackPart[] = [
  { kind: 'floor', floorId: 'GF', points: [[0, 0], [1, 0]], duration: 6000 },
  { kind: 'transition', floorId: '01', points: [[1, 0]], framePoints: [], fromNodeId: 'a', duration: 200 },
  { kind: 'floor', floorId: '01', points: [[1, 0], [2, 0]], duration: 3800 },
];
let host: HTMLDivElement; let root: Root;
beforeEach(() => { host = document.createElement('div'); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

function mount(rtl: boolean, language: 'en' | 'ar' = 'en') {
  const handle = { current: null as ScrubberHandle | null };
  const calls = { start: vi.fn(), seek: vi.fn(), end: vi.fn() };
  act(() => root.render(<RouteScrubber parts={parts} language={language} rtl={rtl} value={0} handle={handle} floorLabel={id => id} onScrubStart={calls.start} onScrub={calls.seek} onScrubEnd={calls.end} />));
  const slider = host.querySelector('[role=slider]') as HTMLElement; const track = host.querySelector('.scrubber-track') as HTMLElement;
  track.getBoundingClientRect = () => ({ left: 100, width: 1000, top: 0, height: 10, right: 1100, bottom: 10, x: 100, y: 0, toJSON: () => ({}) });
  return { handle, calls, slider };
}
function pointerEvent(type: string, clientX: number, pointerId = 1) {
  const event = new MouseEvent(type, { bubbles: true, clientX, button: 0 });
  Object.defineProperties(event, { pointerId: { value: pointerId }, pointerType: { value: 'touch' } });
  return event;
}

describe('RouteScrubber', () => {
  it('exposes slider semantics with a floor and percent value text', () => {
    const { slider } = mount(false);
    expect(slider.getAttribute('aria-valuemin')).toBe('0'); expect(slider.getAttribute('aria-valuemax')).toBe('100'); expect(slider.getAttribute('aria-valuenow')).toBe('0');
    expect(slider.getAttribute('aria-valuetext')).toBe('Floor GF, 0%');
    expect(slider.getAttribute('aria-label')).toBe('Route preview position');
  });
  it('is bilingual', () => {
    const { slider } = mount(true, 'ar');
    expect(slider.getAttribute('aria-label')).toBe('موضع معاينة المسار');
    expect(slider.getAttribute('aria-valuetext')).toContain('الطابق');
  });
  it('marks the floor change once and moves the thumb without rendering', () => {
    const { slider, handle, calls } = mount(false);
    expect(host.querySelectorAll('[data-testid=scrubber-floor-mark]').length).toBe(1);
    act(() => { slider.dispatchEvent(pointerEvent('pointerdown', 600)); });
    expect(calls.start).toHaveBeenCalledTimes(1); expect(calls.seek).toHaveBeenLastCalledWith(.5);
    const node = host.querySelector('[role=slider]');
    act(() => { slider.dispatchEvent(pointerEvent('pointermove', 800)); slider.dispatchEvent(pointerEvent('pointermove', 900)); });
    expect(calls.seek.mock.calls.at(-1)![0]).toBeCloseTo(.8);
    expect(slider.getAttribute('aria-valuenow')).toBe('80'); expect(slider.getAttribute('aria-valuetext')).toBe('Floor 01, 80%');
    expect(host.querySelector('[role=slider]')).toBe(node); // moved by direct DOM writes, not re-created
    act(() => { slider.dispatchEvent(pointerEvent('pointerup', 900)); });
    expect(calls.end).toHaveBeenCalledTimes(1);
    act(() => handle.current!.set(.1)); expect(slider.getAttribute('aria-valuenow')).toBe('10');
  });
  it('ignores a second pointer while one is dragging', () => {
    const { slider, calls } = mount(false);
    act(() => { slider.dispatchEvent(pointerEvent('pointerdown', 200, 1)); slider.dispatchEvent(pointerEvent('pointerdown', 900, 2)); });
    expect(calls.start).toHaveBeenCalledTimes(1);
  });
  it('runs right to left in RTL', () => {
    const { slider, calls } = mount(true, 'ar');
    act(() => { slider.dispatchEvent(pointerEvent('pointerdown', 1000)); });
    expect(calls.seek.mock.calls.at(-1)![0]).toBeCloseTo(.1);
  });
  it('steps with the keyboard (screen direction in RTL)', () => {
    const { slider, calls } = mount(false);
    act(() => { slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); });
    expect(calls.seek.mock.calls.at(-1)![0]).toBeCloseTo(.02); expect(calls.start).toHaveBeenCalledTimes(1); expect(calls.end).toHaveBeenCalledTimes(1);
    act(() => { slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true })); });
    expect(calls.seek).toHaveBeenLastCalledWith(1);
    act(() => { slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true })); });
    expect(calls.seek).toHaveBeenLastCalledWith(0);
  });
});
