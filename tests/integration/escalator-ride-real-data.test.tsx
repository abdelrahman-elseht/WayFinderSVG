// @vitest-environment jsdom
// D048 with the real GF and 01 data: the route chosen from the transition dialog (West Escalator) must contain the ride part, and
// playback positions inside it must put the route tip on the escalator axis between the landings.
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { FloorBundle, FloorData, Point, RoomContent } from '@wayfinding/map-engine';
import { validateFloorBundle } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { multiFloorNavigation } from '../../apps/web/lib/multi-floor-navigation';
import { createReveal, effectiveReveal, revealRoute } from '../../apps/web/components/map-render/routeReveal';
import type { RideVisualRoute } from '../../apps/web/components/map-render/escalatorRide';
import { createChaseState, stepChase } from '../../apps/web/components/map-render/followChase';
import { floorCenter } from '../../apps/web/components/map-render/sceneModel';
import gf from '../../data/buildings/B03/GF.json'; import gfGraph from '../../data/buildings/B03/GF.graph.json'; import gfContent from '../../content/B03/GF.json';
import first from '../../data/buildings/B03/01.json'; import firstGraph from '../../data/buildings/B03/01.graph.json'; import firstContent from '../../content/B03/01.json';

type MapProps = { floor: { id: string; viewBox: [number, number, number, number] }; visualRoute: RideVisualRoute; liveReveal: { current: number }; playbackPhase?: string };
const browser = vi.hoisted(() => ({ map: {} as MapProps }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => (props: MapProps) => { browser.map = props; return <div data-testid="floor-map" />; } }));
vi.mock('@react-three/drei', () => ({ Html: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const turnDegrees = (a: Point, b: Point, c: Point) => {
  const u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]];
  return Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])) * 180 / Math.PI;
};

/** Plays the real route chosen from the transition dialog and records, per 10 ms step, the floor and the drawn line. */
async function playFlow(startCode: string | null, destinationCode: string) {
  const bundles: FloorBundle[] = [
    validateFloorBundle(structuredClone(gf), structuredClone(gfGraph), structuredClone(gfContent), { allowUnsafeGeometry: true }),
    validateFloorBundle(structuredClone(first), structuredClone(firstGraph), structuredClone(firstContent), { allowUnsafeGeometry: true }),
  ];
  const rooms = [...(gf as unknown as FloorData).rooms, ...(first as unknown as FloorData).rooms];
  const room = (code: string) => rooms.find(item => item.code === code)!;
  let now = 0; let tick: FrameRequestCallback = () => {};
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { tick = callback; return 1; });
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  const ground = bundles[0];
  render(<WayfindingApp floorData={ground.floorData} graph={ground.graph} contents={ground.contents as RoomContent[]} floorBundles={bundles}
    routeGraph={multiFloorNavigation(bundles)} floorOptions={bundles.map(bundle => bundle.floorData.floor)}
    audioService={{ speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true }} />);
  if (startCode) fireEvent.change(screen.getByTestId('start-select'), { target: { value: room(startCode).id } });
  fireEvent.change(screen.getByTestId('destination-select'), { target: { value: room(destinationCode).id } });
  fireEvent.click(await screen.findByRole('button', { name: /Escalator route/ }));
  await waitFor(() => expect(screen.getByTestId('route-status').className).toContain('ok'));
  const total = (window as unknown as { __playback: { duration: () => number } }).__playback.duration();
  const frames: { t: number; floor: string; visual: RideVisualRoute; reveal: number; center: [number, number] }[] = [];
  for (let t = 0; t <= total; t += 10) {
    now = t; act(() => tick(now));
    // D049: playback pauses at the floor change with a notice; a key press ends it, as a visitor's tap would, and the ride goes on.
    if (screen.queryByTestId('floor-notice')) act(() => { fireEvent.keyDown(window, { key: 'Enter' }); });
    frames.push({ t, floor: browser.map.floor.id, visual: browser.map.visualRoute, reveal: effectiveReveal(browser.map.visualRoute, browser.map.liveReveal), center: floorCenter(browser.map.floor.viewBox) as [number, number] });
  }
  return frames;
}

/** The Canvas path: the frames the app handed to the map, fed one by one through the follow camera's own per-frame step. */
function expectCarriedCamera(frames: Awaited<ReturnType<typeof playFlow>>, destination: string) {
  const state = createChaseState(frames[0].floor);
  state.overviewPose.px = 0; state.overviewPose.py = 20; state.overviewPose.pz = 20;
  const relative = (): number[] => { const at = state.anchor ?? state.aim; return [state.shown.px - at.x, state.shown.py, state.shown.pz - at.z, state.shown.tx - at.x, state.shown.ty, state.shown.tz - at.z]; }; // relative to the escalator entry
  const step = (frame: (typeof frames)[number]) => { stepChase(state, { active: true, visual: frame.visual, floorId: frame.floor, reveal: frame.reveal, center: frame.center, dt: .01 }); return relative(); };
  const distance = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
  const switchAt = frames.findIndex(frame => frame.floor === destination);
  let previous: number[] = []; const normal: number[] = []; let headingBefore = 0; let visibleModes = 0;
  frames.forEach((frame, i) => {
    const rel = step(frame);
    if (i === 0) { previous = rel; return; }
    const change = distance(rel, previous);
    if (i < switchAt && i >= switchAt - 50) normal.push(change);
    if (i === switchAt - 1) headingBefore = state.heading;
    if (i === switchAt) {
      expect(change, 'the pose relative to the entry changed at the switch frame').toBeLessThan(.01); // under 1 plan unit
      expect(Math.abs(Math.atan2(Math.sin(state.heading - headingBefore), Math.cos(state.heading - headingBefore))) * 180 / Math.PI, 'heading changed at the switch').toBeLessThan(.5);
      expect(state.k, 'the camera fell back to the overview').toBeGreaterThan(.99);
    }
    if (i > switchAt && i <= switchAt + 50) { expect(change, 'a jump after the switch (frame ' + (i - switchAt) + ')').toBeLessThan(Math.max(...normal) * 1.5 + .01); expect(state.k).toBeGreaterThan(.99); visibleModes += 1; }
    previous = rel;
  });
  expect(visibleModes).toBe(50);
}

/** Shared checks: the switch is at the ride start, the ride is on the destination floor's lane and the line leaves the lane without a hook. */
function expectRide(frames: Awaited<ReturnType<typeof playFlow>>, startFloor: string, destination: string, laneX: number, oldLaneX: number) {
  const firstDestination = frames.findIndex(frame => frame.floor === destination);
  expect(firstDestination, 'never switched').toBeGreaterThan(0);
  const at = frames[firstDestination];
  expect(at.visual.ride, 'no ride in the line drawn at the switch').toBeDefined(); // switch frame already draws the ride
  expect(at.reveal).toBeLessThan(.1);
  expect(frames[firstDestination - 1].floor).toBe(startFloor);
  const { visual } = at; const ride = visual.ride!;
  const [near, far] = [visual.points[ride.index], visual.points[ride.index + 1]];
  // The old floor's line ends at that floor's lane entry (the same lane and end), travelling the way the ride does, so the escalator stays put on screen.
  const before = frames[firstDestination - 1].visual;
  expect(before.leave, 'the old floor line does not end at the lane entry').toBeDefined();
  expect(before.points.at(-1)![0]).toBeCloseTo(oldLaneX, 0);
  const gap = Math.abs(Math.atan2(Math.sin(before.leave!.heading - ride.heading), Math.cos(before.leave!.heading - ride.heading))) * 180 / Math.PI;
  expect(gap, 'heading at the switch differs between floors').toBeLessThan(5);
  expect(frames[firstDestination - 1].reveal).toBeGreaterThan(.97);
  expect(near[0]).toBeCloseTo(laneX, 0); expect(far[0]).toBeCloseTo(laneX, 0);
  // Every sample between the switch and the end of the ride keeps the same line (no swap, no pause) and lies on the lane axis.
  const tip = createReveal(); let sawFar = false;
  for (const frame of frames.slice(firstDestination)) {
    expect(frame.floor).toBe(destination);
    if (frame.visual !== visual) continue; // the floor part has its own object only if rebuilt; none expected
    revealRoute(visual, frame.reveal, tip);
    if (Math.hypot(tip.tipX - far[0], tip.tipY - far[1]) < 3) sawFar = true;
  }
  expect(sawFar, 'the tip never reached the lane exit').toBe(true);
  expect(frames.at(-1)!.floor).toBe(destination);
  // After the exit: the first 40 units of the line turn by less than 120 degrees at every vertex (no back-and-forth).
  const head: Point[] = [far]; let arc = 0;
  for (const p of visual.points.slice(ride.index + 2)) { arc += Math.hypot(p[0] - head.at(-1)![0], p[1] - head.at(-1)![1]); head.push(p); if (arc >= 40) break; }
  for (let i = 2; i < head.length; i++) expect(turnDegrees(head[i - 2], head[i - 1], head[i])).toBeLessThan(120);
}

it('up (GF Main Entrance to 01 F-32): the ride is on 01, east lane, from the first frame of the switch', async () => {
  const frames = await playFlow(null, 'F-32');
  expectRide(frames, 'GF', '01', 2072.4, 2209.8); expectCarriedCamera(frames, '01');
});

it('down (01 F-32 to GF G-24): the ride is on GF, west lane, from the first frame of the switch', async () => {
  const frames = await playFlow('F-32', 'G-24');
  expectRide(frames, '01', 'GF', 2165.6, 2029.3); expectCarriedCamera(frames, 'GF');
});
