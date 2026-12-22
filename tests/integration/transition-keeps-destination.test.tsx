// @vitest-environment jsdom
// Cross-floor journey: the destination the visitor chose must survive the floor change that playback makes (escalator ride start / lift), including the
// tap that ends the "Going to <floor>" notice. Reported on the kiosk: GF start, Bionics and Rehabilitation Lab (F-11) on 01, Go there, escalator; after the
// floor change the Library (F-31, the block under the finger beside the escalator landing) card opened instead of Bionics.
// Cause: the notice used to turn `pointer-events: none` on at pointer-down, so the browser delivered the tap's click to the map under it, where react-three-fiber
// (stale initialHits) selected the block under the finger. The test models that browser rule: the click goes to the topmost element that takes pointer events.
import React from 'react';
import { readFileSync } from 'node:fs';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FloorBundle, FloorData, Room, RoomContent } from '@wayfinding/map-engine';
import { validateFloorBundle } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { FLOOR_NOTICE_FADE_MS } from '../../apps/web/components/FloorChangeNotice';
import { roomName } from '../../apps/web/lib/display-name';
import { multiFloorNavigation } from '../../apps/web/lib/multi-floor-navigation';
import gf from '../../data/buildings/B03/GF.json'; import gfGraph from '../../data/buildings/B03/GF.graph.json'; import gfContent from '../../content/B03/GF.json';
import first from '../../data/buildings/B03/01.json'; import firstGraph from '../../data/buildings/B03/01.graph.json'; import firstContent from '../../content/B03/01.json';

// The map is a stand-in that keeps the props the app gives it, so the test can play what a tap on a block does (`onSelect`) and read the drawn route.
const mapProps: { current: { onSelect?: (id: string) => void; route?: [number, number][] } } = { current: {} };
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => function MapStandIn(props: { onSelect?: (id: string) => void; route?: [number, number][] }) { mapProps.current = props; return <div data-testid="floor-map" />; } }));
vi.mock('@react-three/drei', () => ({ Html: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
let style: HTMLStyleElement;
beforeEach(() => { style = document.createElement('style'); style.textContent = readFileSync('apps/web/app/kiosk.css', 'utf8'); document.head.appendChild(style); });
afterEach(() => { style.remove(); cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); mapProps.current = {}; });

type Playback = { phase: () => string; floor: () => string; progress: () => number };
const playback = () => (window as unknown as { __playback: Playback }).__playback;
const allRooms = [...(gf as unknown as FloorData).rooms, ...(first as unknown as FloorData).rooms];
const byCode = (code: string) => allRooms.find(room => room.code === code)!;
const nodePoint = (graph: { nodes: { id: string; point: number[] }[] }, id: string) => graph.nodes.find(node => node.id === id)!.point;
const LIBRARY = byCode('F-31');

async function open() {
  const bundles: FloorBundle[] = [
    validateFloorBundle(structuredClone(gf), structuredClone(gfGraph), structuredClone(gfContent), { allowUnsafeGeometry: true }),
    validateFloorBundle(structuredClone(first), structuredClone(firstGraph), structuredClone(firstContent), { allowUnsafeGeometry: true }),
  ];
  let now = 0; let queue: FrameRequestCallback[] = []; // every requested frame runs (the card measures in its own), not only the latest
  const tick = (time: number) => { const due = queue; queue = []; due.forEach(callback => callback(time)); };
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { queue.push(callback); return queue.length; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const ground = bundles[0];
  render(<WayfindingApp floorData={ground.floorData} graph={ground.graph} contents={ground.contents as RoomContent[]} floorBundles={bundles}
    routeGraph={multiFloorNavigation(bundles)} floorOptions={bundles.map(bundle => bundle.floorData.floor)}
    audioService={{ speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true }} />);
  /** Advances the frame loop (20 ms frames of fake time) until `until`; the notice's own timers are fake too, so they move with it. */
  const run = (until: () => boolean, limit = 120000) => {
    for (let spent = 0; spent <= limit; spent += 20) { if (until()) return true; now += 20; act(() => { vi.advanceTimersByTime(20); tick(now); }); }
    return until();
  };
  return { run };
}

const destinationValue = () => (screen.getByTestId('destination-select') as HTMLSelectElement).value;
const cardTitle = () => document.querySelector('.rp-title')?.textContent ?? '';
const notice = () => screen.queryByTestId('floor-notice');
/** The browser delivers a tap's click to the topmost element that takes pointer events at the finger: the notice while it does, else the map under it. */
function tapTarget() { const el = notice(); return el && getComputedStyle(el).pointerEvents !== 'none' ? 'notice' : 'map'; }
/** One finger on the notice for `heldMs`, then release and the click the browser sends. `blockUnderFinger` is the room whose block the map has there. */
function tapNotice(heldMs: number, blockUnderFinger: string) {
  const el = notice()!;
  fireEvent.pointerDown(el);
  act(() => { vi.advanceTimersByTime(heldMs); });
  fireEvent.pointerUp(el);
  if (tapTarget() === 'notice') fireEvent.click(notice()!); else act(() => { mapProps.current.onSelect?.(blockUnderFinger); });
}

type Flow = { destination: string; option: 'escalator' | 'elevator'; start?: string; blockUnderFinger: string };
/** Plays a cross-floor journey up to the floor-change notice, taps it, then plays to the end; returns what was visible at each step. */
async function journey(flow: Flow, gesture: 'quick-tap' | 'long-press' | 'wait') {
  const { run } = await open();
  const destination = byCode(flow.destination);
  if (flow.start) fireEvent.change(screen.getByTestId('start-select'), { target: { value: byCode(flow.start).id } });
  fireEvent.change(screen.getByTestId('destination-select'), { target: { value: destination.id } });
  fireEvent.click(await screen.findByTestId(`transition-choice-${flow.option}`));
  await waitFor(() => expect(screen.getByTestId('route-status').className).toContain('ok'));
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); // only the notice's own timers; the frame loop is driven by hand
  expect(run(() => !!notice())).toBe(true);
  expect(playback().floor()).toBe(destination.floorId);
  if (gesture === 'quick-tap') tapNotice(60, flow.blockUnderFinger);
  if (gesture === 'long-press') tapNotice(FLOOR_NOTICE_FADE_MS + 200, flow.blockUnderFinger);
  const seen = new Set<string>();
  const look = () => seen.add(`${destinationValue()}|${cardTitle()}`);
  look();
  expect(run(() => { look(); return playback().phase() === 'complete'; })).toBe(true);
  look();
  return { destination, seen: [...seen], run };
}
const expectDestinationKept = (seen: string[], destination: Room) => {
  const name = roomName(destination, 'en');
  for (const state of seen) {
    const [value, title] = state.split('|');
    expect(value, `destination select in state "${state}"`).toBe(destination.id);
    if (title) expect(title, `open card in state "${state}"`).toBe(name); // no card yet (route on the other floor) is fine; any card is the destination's
  }
  expect(cardTitle(), 'the card that is open at arrival').toBe(name);
};
/** The drawn route of the destination floor ends at the destination's approach node. */
const expectRouteEndsAt = (destination: { floorId: string; doorNodeId?: string | null }) => {
  const graph = destination.floorId === '01' ? firstGraph : gfGraph;
  const end = nodePoint(graph as never, destination.doorNodeId!);
  const route = mapProps.current.route ?? [];
  const last = route[route.length - 1];
  expect(last && Math.hypot(last[0] - end[0], last[1] - end[1])).toBeLessThan(2);
};

describe('GF start to a First Floor room', () => {
  const bionics: Flow = { destination: 'F-11', option: 'escalator', blockUnderFinger: LIBRARY.id };
  it('Bionics and Rehabilitation Lab (F-11): waiting out the notice keeps the destination and its card', async () => {
    const { destination, seen } = await journey(bionics, 'wait'); expectDestinationKept(seen, destination); expectRouteEndsAt(destination);
  });
  it('F-11: a quick tap that ends the notice does not select the Library under the finger', async () => {
    const { destination, seen } = await journey(bionics, 'quick-tap'); expectDestinationKept(seen, destination); expectRouteEndsAt(destination);
  });
  it('F-11: a long press (finger still down after the fade) does not select the Library either', async () => {
    const { destination, seen } = await journey(bionics, 'long-press'); expectDestinationKept(seen, destination); expectRouteEndsAt(destination);
  });
  it('F-11 by lift: the same tap keeps the destination', async () => {
    const { destination, seen } = await journey({ ...bionics, option: 'elevator' }, 'quick-tap'); expectDestinationKept(seen, destination); expectRouteEndsAt(destination);
  });
  it('AI Lab (F-55), far from the escalator landing: the same tap keeps the destination', async () => {
    const { destination, seen } = await journey({ destination: 'F-55', option: 'escalator', blockUnderFinger: LIBRARY.id }, 'quick-tap'); expectDestinationKept(seen, destination); expectRouteEndsAt(destination);
  });
});

describe('First Floor start to a Ground Floor room (the other direction)', () => {
  it('G-24: a quick tap on the notice does not select a block of the arrival floor', async () => {
    const { destination, seen } = await journey({ start: 'F-55', destination: 'G-24', option: 'escalator', blockUnderFinger: byCode('G-45').id }, 'quick-tap');
    expectDestinationKept(seen, destination); expectRouteEndsAt(destination);
  });
});

describe('the notice owns the whole tap', () => {
  it('stays on screen until the click of the tap that ended it has been taken, then goes', async () => {
    const { run } = await open();
    fireEvent.change(screen.getByTestId('destination-select'), { target: { value: byCode('F-11').id } });
    fireEvent.click(await screen.findByTestId('transition-choice-escalator'));
    await waitFor(() => expect(screen.getByTestId('route-status').className).toContain('ok'));
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    expect(run(() => !!notice())).toBe(true);
    const el = notice()!;
    fireEvent.pointerDown(el);
    act(() => { vi.advanceTimersByTime(FLOOR_NOTICE_FADE_MS + 100); });
    expect(notice()).not.toBeNull(); // finger still down: the fade is over, the notice stays as the tap's target
    expect(playback().phase()).toBe('playing'); // the tap already let the route continue
    fireEvent.pointerUp(el);
    const click = new MouseEvent('click', { bubbles: true, cancelable: true }); const reached = vi.fn();
    document.body.addEventListener('click', reached);
    act(() => { el.dispatchEvent(click); });
    document.body.removeEventListener('click', reached);
    expect(click.defaultPrevented).toBe(true); expect(reached).not.toHaveBeenCalled();
    expect(notice()).toBeNull();
  });
});
