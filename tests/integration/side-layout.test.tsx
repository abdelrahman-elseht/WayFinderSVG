// @vitest-environment jsdom
// The kiosk page on a screen in the hand held sideways (D-academy-8): the place card is the sheet, standing at the side (quick/side-layout.css).
import React from 'react';
import { readFileSync } from 'node:fs';
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Floor, Room } from '@wayfinding/map-engine';
import { RoomPopup } from '../../apps/web/components/room-popup/RoomPopup';
import { createPopupBridge } from '../../apps/web/components/room-popup/popupBridge';
import { DockedRoomCard } from '../../apps/web/components/low-reach/DockedRoomCard';
import floor from '../../data/buildings/B03/GF.json';

beforeAll(() => { globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver; });
// 844 x 390 with a finger: wider than 600, short and coarse.
beforeEach(() => vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('(max-height: 500px) and (pointer: coarse)'), media: query, addEventListener() {}, removeEventListener() {} })));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const room = floor.rooms.find(item => item.polygon || item.displayFootprint) as unknown as Room;
const shell = (routeScreen = false) => render(<RoomPopup bridge={createPopupBridge()} routeScreen={routeScreen} room={room} floor={floor.floor as Floor} language="en" takeFocus={false} destinationLabel={false} reducedMotion={false} />).container.querySelector('.room-popup')!;

describe('held sideways', () => {
  it('uses the sheet, but not on the route screen', () => {
    expect(shell().hasAttribute('data-sheet')).toBe(true);
    cleanup();
    expect(shell(true).hasAttribute('data-sheet')).toBe(false);
  });
  it('leaves the Low reach card alone', () => {
    const { container } = render(<DockedRoomCard room={room} floor={floor.floor as Floor} language="en" takeFocus={false} />);
    expect(container.querySelector('[data-sheet],.rp-sheet-more')).toBeNull();
  });
  it('stands at the side, one screen high, with the narrow screen\'s controls', () => {
    const css = readFileSync('apps/web/components/quick/side-layout.css', 'utf8');
    expect(css).toContain('@media(min-width:601px) and (max-height:500px) and (pointer:coarse)');
    expect(css).toMatch(/height:100dvh;min-height:0;overflow:hidden/);
    expect(css).toMatch(/\.room-popup\[data-sheet\]\{[^}]*inset-inline:auto 0;width:var\(--side-w\)/);
    expect(readFileSync('apps/web/components/quick/quick-narrow.css', 'utf8')).toContain('@media(max-width:800px),(max-height:500px) and (pointer:coarse)');
    expect(css.replace(/\/\*[\s\S]*?\*\//g, '').match(/#[0-9a-fA-F]{3,8}\b|rgba?\(|font-family|font-size:\s*[\d.]+px/g) ?? []).toEqual([]);
  });
});
