// @vitest-environment jsdom
// Owns: counting invalidate() calls made by RouteEndpointPin while the canvas is idle (frameloop 'demand').
// Writes a count to PIN_IDLE_OUT when set (evidence only); excludes visual/geometry checks (see route-endpoint-pin.test.tsx).
import { act } from 'react';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoot, extend, type Catalogue, type RootState, type RootStore } from '@react-three/fiber';
import type * as THREE from 'three';
import { RouteEndpointPin } from '../../apps/web/components/RouteEndpointPin';

extend(createRequire(import.meta.url)('three') as Catalogue);
let root: ReturnType<typeof createRoot>;
let store: RootStore;
let state: RootState;

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
  root = createRoot(document.createElement('canvas'));
  await root.configure({
    frameloop: 'never', orthographic: true, size: { width: 800, height: 600, top: 0, left: 0 },
    camera: { position: [5, 30, 22], zoom: 35 },
    gl: { render: vi.fn(), setSize: vi.fn(), setPixelRatio: vi.fn() } as unknown as THREE.WebGLRenderer,
  });
});
afterEach(async () => { await act(async () => root.unmount()); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function frame(delta: number) { act(() => state.internal.subscribers.forEach(s => s.ref.current(state, delta))); }

describe('RouteEndpointPin idle redraw', () => {
  it('makes 0 invalidate() calls over 2 s of idle (demand) frames', async () => {
    await act(async () => { store = root.render(null); });
    const invalidate = vi.fn<RootState['invalidate']>();
    await act(async () => { store.setState({ invalidate: invalidate as RootState['invalidate'], frameloop: 'demand' }); });
    await act(async () => { state = root.render(<RouteEndpointPin role="origin" position={[0, .095, 0]} forcedColors={false} />).getState(); });
    state = store.getState();
    invalidate.mockClear();
    for (let i = 0; i < 120; i++) frame(1 / 60); // 2 s at 60 fps
    const count = invalidate.mock.calls.length;
    if (process.env.PIN_IDLE_OUT) fs.writeFileSync(process.env.PIN_IDLE_OUT, JSON.stringify({ frames: 120, seconds: 2, frameloop: 'demand', invalidateCalls: count }));
    expect(count).toBe(0);
  });
});
