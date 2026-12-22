// @vitest-environment jsdom
// Pause in Follow view (apps/web/components/map-render/RoomPopupDriver.tsx): a destination card that has begun to grow finishes opening, one that
// has not stays the small label, and Continue does not shrink it back. Also the driver's half of "More opens in place": the side is decided with the closed height.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { driveRoomPopup, type FollowInput } from '../../apps/web/components/map-render/RoomPopupDriver';
import { createPopupBridge } from '../../apps/web/components/room-popup/popupBridge';

const ROUTE = 2000;
function setup() {
  const bridge = createPopupBridge();
  const div = () => document.createElement('div');
  Object.assign(bridge, { shell: div(), card: div(), plate: div(), content: div(), tail: div(), labelShell: div(), targetId: 'room', growthId: 'room', minimized: true, bounds: { left: 0, top: 0, right: 1000, bottom: 800 } });
  bridge.resolve = () => ({ id: 'room', ring: new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), roofY: .3, baseY: 0 });
  const camera = new THREE.OrthographicCamera(-10, 10, 8, -8, .1, 100);
  camera.position.set(0, 20, 0); camera.lookAt(0, 0, 0);
  const frame = (remaining: number, dt = .05) => driveRoomPopup(bridge, camera, { width: 1000, height: 800 }, { k: 1, remaining, routeLength: ROUTE, dt } as FollowInput);
  const plate = () => Number(bridge.plate!.style.opacity);
  const content = () => Number(bridge.content!.style.opacity);
  return { bridge, frame, plate, content };
}
/** Just inside the growth window: the plate is in, the body is still empty. */
const HALF = 280;

describe('pause while the destination card grows', () => {
  it('finishes opening over several frames and stays open on Continue', () => {
    const { bridge, frame, plate, content } = setup();
    frame(HALF);
    expect(plate()).toBeGreaterThan(0); expect(content()).toBe(0);
    bridge.paused = true;
    expect(frame(HALF)).toBe(true); // still moving: the loop is asked for the next frame
    expect(content()).toBeLessThan(1);
    const seen: number[] = [];
    for (let i = 0; i < 30; i++) { frame(HALF); seen.push(content()); }
    expect(content()).toBe(1); expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(frame(HALF)).toBe(false);
    bridge.paused = false; frame(HALF - 5);
    expect(content()).toBe(1);
  });
  it('stays the small label if it had not begun', () => {
    const { bridge, frame, plate } = setup();
    bridge.paused = true;
    for (let i = 0; i < 30; i++) frame(ROUTE);
    expect(plate()).toBe(0);
    expect(bridge.labelShell!.style.visibility).toBe('visible');
  });
  it('follows the arrow as before while nothing is paused', () => {
    const { frame, content } = setup();
    for (let i = 0; i < 30; i++) frame(HALF);
    expect(content()).toBe(0);
  });
});

describe('More on the card', () => {
  /** A card placed by the block alone (no Follow view), 320 x 400 closed. */
  function placed(rtl = false) {
    const page = setup(); const { bridge } = page;
    Object.assign(bridge, { minimized: false, growthId: null, rtl, cardW: 320, cardH: 400, baseH: 400 });
    const draw = () => driveRoomPopup(bridge, new THREE.OrthographicCamera(), { width: 1000, height: 800 });
    const at = () => {
      const [ax, ay] = bridge.shell!.style.transform.match(/-?[\d.]+(?=px)/g)!.map(Number);
      const [ox, oy] = bridge.card!.style.transform.match(/-?[\d.]+(?=px)/g)!.map(Number);
      return { x: ax + ox, y: ay + oy, side: bridge.shell!.dataset.side, tail: Number(bridge.tail!.style.opacity) };
    };
    const camera = new THREE.OrthographicCamera(-10, 10, 8, -8, .1, 100); camera.position.set(0, 20, 0); camera.lookAt(0, 0, 0);
    return { bridge, at, draw: () => { void draw; driveRoomPopup(bridge, camera, { width: 1000, height: 800 }); } };
  }
  it.each([false, true])('does not send the card to another side; Less returns it exactly (rtl %s)', rtl => {
    const { bridge, at, draw } = placed(rtl);
    draw(); const closed = at();
    bridge.cardH = 760; draw(); const open = at();
    expect(open.side).toBe(closed.side); expect(open.x).toBeCloseTo(closed.x, 2);
    expect(open.y).toBeCloseTo(Math.min(closed.y, Math.max(12, 800 - 12 - 760)), 2);
    bridge.cardH = 400; draw(); expect(at()).toEqual(closed);
  });
});
