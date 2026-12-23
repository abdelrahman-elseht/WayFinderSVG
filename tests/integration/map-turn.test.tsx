// @vitest-environment jsdom
// D-academy-5: the "Turn the map" button, reset, the flat fallback, and the scene's eased or (reduced motion) instant step.
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import * as THREE from 'three';
import type { FloorData, RoomContent } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { MapTurn, azimuthOf } from '../../apps/web/components/map-render/MapTurn';
import { DEFAULT_AZIMUTH, TURN_STEP } from '../../apps/web/components/map-render/mapTurn';
import { syntheticCorner } from '../fixtures/routing';
import floorJson from '../../data/buildings/B03/GF.json';
import contentJson from '../../content/B03/GF.json';

const scene = vi.hoisted(() => ({ props: {} as { turn?: number; reset?: number; onFlat?: () => void }, camera: null as unknown, frame: (() => {}) as () => void, canvas: null as unknown }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => (props: typeof scene.props) => { scene.props = props; return <div />; } }));
vi.mock('@react-three/fiber', () => ({ useThree: () => ({ camera: scene.camera, gl: { domElement: scene.canvas }, invalidate: () => {} }), useFrame: (run: () => void) => { scene.frame = run; } }));

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it('has one turn button that counts presses, the reset button that asks for the default view, and neither turn button on the flat map', () => {
  const audio = { speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true };
  render(<WayfindingApp floorData={structuredClone(floorJson) as unknown as FloorData} graph={syntheticCorner()} contents={contentJson as RoomContent[]} audioService={audio} />);
  const button = screen.getByRole('button', { name: 'Turn the map' });
  expect(scene.props.turn).toBe(0);
  fireEvent.click(button); fireEvent.click(button);
  expect(scene.props.turn).toBe(2);
  const reset = scene.props.reset!;
  fireEvent.click(screen.getByRole('button', { name: 'Reset map view' }));
  expect(scene.props.reset).toBe(reset + 1);
  act(() => scene.props.onFlat!());
  expect(screen.queryByRole('button', { name: 'Turn the map' })).toBeNull();
});

describe('the scene step', () => {
  const mount = (reducedMotion: boolean, framing?: { current: { isHome(): boolean; hold(): void; settle(refit: boolean): void } }) => {
    const camera = new THREE.OrthographicCamera(); const target = new THREE.Vector3(1, 0, 2);
    camera.position.set(6, 30, 24); camera.lookAt(target);
    scene.camera = camera; scene.canvas = document.createElement('canvas');
    const controls = { current: { target, update: () => {} } };
    const hook = renderHook(props => MapTurn({ controls: controls as never, disabled: false, minPinchGap: 64, reducedMotion, framing, ...props }), { initialProps: { turn: 0, reset: 0 } });
    return { hook, angle: () => azimuthOf(camera, target) - DEFAULT_AZIMUTH, target, camera };
  };
  it('turns 45 degrees at once with reduced motion, about the same point and at the same height', () => {
    const view = mount(true);
    view.hook.rerender({ turn: 1, reset: 0 });
    expect(view.angle()).toBeCloseTo(TURN_STEP);
    expect(view.target.toArray()).toEqual([1, 0, 2]);
    expect(view.camera.position.y).toBeCloseTo(30);
  });
  it('eases there otherwise, and a reset ends a running step', () => {
    let now = 0; vi.spyOn(performance, 'now').mockImplementation(() => now);
    const view = mount(false);
    view.hook.rerender({ turn: 1, reset: 0 });
    expect(view.angle()).toBeCloseTo(0);
    now = 100; scene.frame();
    expect(view.angle()).toBeGreaterThan(0); expect(view.angle()).toBeLessThan(TURN_STEP);
    now = 1000; scene.frame();
    expect(view.angle()).toBeCloseTo(TURN_STEP);
    view.hook.rerender({ turn: 2, reset: 0 }); view.hook.rerender({ turn: 2, reset: 1 });
    now = 2000; scene.frame();
    expect(view.angle()).toBeCloseTo(TURN_STEP);
  });
  it('notes the view a right drag or a second finger begins from, not a left press or one finger', () => {
    const hold = vi.fn(); mount(true, { current: { isHome: () => true, hold, settle: () => {} } });
    const canvas = scene.canvas as HTMLCanvasElement;
    const press = (init: Record<string, unknown>) => { const event = new Event('pointerdown', { bubbles: true }); Object.assign(event, init); canvas.dispatchEvent(event); };
    press({ pointerType: 'mouse', button: 0 }); press({ pointerType: 'touch', pointerId: 1, clientX: 0, clientY: 0 });
    expect(hold).not.toHaveBeenCalled();
    press({ pointerType: 'touch', pointerId: 2, clientX: 200, clientY: 0 });
    expect(hold).toHaveBeenCalledTimes(1);
    press({ pointerType: 'mouse', button: 2 });
    expect(hold).toHaveBeenCalledTimes(2);
  });
  it('refits the whole view with the turn, and leaves a zoomed-in one as it is', () => {
    for (const whole of [true, false]) {
      const settle = vi.fn();
      const view = mount(true, { current: { isHome: () => whole, hold: () => {}, settle } });
      view.hook.rerender({ turn: 1, reset: 0 });
      expect(settle.mock.calls).toEqual([[whole]]);
      view.hook.unmount();
    }
  });
});
