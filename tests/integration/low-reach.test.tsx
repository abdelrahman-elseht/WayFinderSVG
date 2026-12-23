// @vitest-environment jsdom
// Ownership: Low reach mode (D036) through the real WayfindingApp with the map stubbed: the toggle, the strip, room stepping and its
// announcements, the docked room card, the strip height setting and the idle reset. Pad camera maths: tests/unit/low-reach-pad-model.test.ts.
import React from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FloorData, NavigationGraph, RoomContent } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { defaultSteppingCuration } from '../../apps/web/lib/low-reach-curation';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import floorJson from '../../data/buildings/B03/GF.json';
import graphJson from '../../data/buildings/B03/GF.graph.json';
import contentJson from '../../content/B03/GF.json';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import { otherLanguage } from '../fixtures/main-screen';
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => () => <div data-testid="isolated-map-stub" /> }));
beforeEach(() => { a11yStore._resetForTests(); });
afterEach(() => { cleanup(); a11yStore._resetForTests(); });
const floor = floorJson as unknown as FloorData; const graph = graphJson as unknown as NavigationGraph; const contents = contentJson as RoomContent[];
const audio = () => ({ speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true });
const mount = (stripHeight?: number) => render(<WayfindingApp floorData={floor} graph={graph} contents={contents} audioService={audio()} settings={stripHeight ? { captionsEnabled: true, voiceEnabled: true, brailleEnabled: false, signsEnabled: false, lowReachStripHeight: stripHeight, lowReachStepping: defaultSteppingCuration() } : undefined} />);
const turnOn = () => { fireEvent.click(screen.getByTestId('low-reach-toggle')); return screen.getByTestId('low-reach-strip'); };
const live = () => screen.getByTestId('live-status').textContent ?? '';

describe('Low reach toggle', () => {
  it('is always present as a labelled pressed-state button and turns the strip on and off', () => {
    mount();
    const toggle = screen.getByTestId('low-reach-toggle');
    expect(toggle.getAttribute('aria-pressed')).toBe('false'); expect(toggle.textContent).toContain('Low reach'); expect(toggle.querySelector('svg.lucide-accessibility')).toBeTruthy();
    expect(screen.queryByTestId('low-reach-strip')).toBeNull();
    const strip = turnOn();
    // On, it says where it leads back to and is not a switch any more.
    expect(screen.getByTestId('low-reach-toggle').getAttribute('aria-pressed')).toBeNull(); expect(screen.getByTestId('low-reach-toggle').textContent).toContain('Full screen');
    expect(strip.getAttribute('aria-label')).toBe('Low reach controls');
    expect(document.documentElement.getAttribute('data-a11y-low-reach')).toBe('on');
    expect(document.querySelector('.wayfinding-app')!.hasAttribute('data-low-reach')).toBe(true);
    fireEvent.click(screen.getByTestId('low-reach-toggle'));
    expect(screen.queryByTestId('low-reach-strip')).toBeNull();
    expect(document.documentElement.hasAttribute('data-a11y-low-reach')).toBe(false);
  });
  it('is also a switch in the accessibility panel and shares the store, which the idle reset clears', async () => {
    mount();
    fireEvent.click(screen.getByTestId('a11y-button'));
    const panel = await screen.findByTestId('a11y-panel');
    fireEvent.click(within(panel).getByRole('button', { name: 'More options' }));
    const sw = within(panel).getByRole('switch', { name: /Low reach/ });
    fireEvent.click(sw);
    expect(a11yStore.get().lowReach).toBe(true);
    expect(screen.getByTestId('low-reach-strip')).toBeTruthy();
    act(() => a11yStore.reset());
    expect(screen.queryByTestId('low-reach-strip')).toBeNull();
    expect(screen.getByTestId('low-reach-toggle').getAttribute('aria-pressed')).toBe('false');
  });
  it('reads the strip height from the CMS setting', () => {
    mount(38);
    expect((document.querySelector('.wayfinding-app') as HTMLElement).style.getPropertyValue('--lr-strip-pct')).toBe('38');
  });
  it('uses Arabic labels and the language button in the strip switches to Arabic (right to left)', () => {
    mount(); turnOn();
    fireEvent.click(otherLanguage());
    expect(document.documentElement.dir).toBe('rtl');
    expect(screen.getByTestId('low-reach-toggle').textContent).toContain('الشاشة الكاملة');
    expect(screen.getByTestId('low-reach-strip').getAttribute('dir')).toBe('rtl');
  });
});

const view = () => screen.getByTestId('low-reach-strip').getAttribute('data-view');
const card = () => screen.getByTestId('lr-room-card');
const openRoom = (id: string) => fireEvent.click(screen.getByTestId('low-reach-strip').querySelector(`[data-room-id="${id}"]`)!);
const goThere = () => fireEvent.click(within(card()).getByRole('button', { name: 'Go there' }));
const LIBRARY = 'B03-GF-G-24';

describe('the strip views', () => {
  it('opens on find: the search, the language switch, the places and a named button for everything else', () => {
    mount(); const strip = turnOn();
    expect(view()).toBe('find');
    for (const id of ['lr-search', 'language-switch', 'lr-room-list', 'lr-start-over', 'lr-mute', 'lr-move', 'floor-switch']) expect(within(strip).getByTestId(id)).toBeTruthy();
    expect(within(strip).getAllByRole('button').every(button => button.getAttribute('aria-label') || button.textContent?.trim())).toBe(true);
    // The language switch stands in the strip only: the header's is gone.
    expect(screen.getAllByTestId('language-switch')).toHaveLength(1);
  });
  it('lists the directory rooms and the count follows the search, in the singular for one', () => {
    mount(); const strip = turnOn();
    expect(within(strip).getByTestId('lr-count').textContent).toBe('30 rooms'); // 54 GF blocks, 24 corridor/stairs/lobby/storage/IT/kitchen/service rooms are not listed (D061)
    fireEvent.change(within(strip).getByTestId('lr-search'), { target: { value: 'toilets' } });
    const count = Number(within(strip).getByTestId('lr-count').textContent!.split(' ')[0]);
    expect(count).toBeGreaterThan(0); expect(count).toBeLessThan(30);
    expect(within(strip).getByTestId('lr-room-list').querySelectorAll('[data-room-id]').length).toBe(count);
    fireEvent.change(within(strip).getByTestId('lr-search'), { target: { value: 'G-24' } });
    expect(within(strip).getByTestId('lr-count').textContent).toBe('1 room');
  });
  it('shows the selected room as the same card inside the strip, with the language switch, and no floating pop-up; close returns to its row', () => {
    mount(); const strip = turnOn(); openRoom(LIBRARY);
    expect(view()).toBe('place');
    expect(within(card()).getByRole('button', { name: 'Start from there' })).toBeTruthy(); expect(within(card()).getByRole('button', { name: 'Go there' })).toBeTruthy();
    expect(within(card()).getByTestId('tts-toggle')).toBeTruthy(); expect(within(card()).getByTestId('language-switch')).toBeTruthy();
    expect(document.querySelector('.room-popup')).toBeNull(); expect(within(strip).queryByTestId('lr-move')).toBeNull();
    expect(document.activeElement).toBe(within(card()).getByTestId('room-details'));
    fireEvent.click(within(card()).getByRole('button', { name: 'Close' }));
    expect(screen.queryByTestId('lr-room-card')).toBeNull(); expect(view()).toBe('find');
    expect(document.activeElement?.getAttribute('data-room-id')).toBe(LIBRARY);
  });
  it('Go there shows the way; End goes back to find, and no card with "Go there" stands there', async () => {
    mount(); turnOn(); openRoom(LIBRARY); goThere();
    expect(view()).toBe('way'); expect(screen.getByTestId('low-reach-strip').contains(screen.getByTestId('route-card'))).toBe(true);
    expect(screen.queryByTestId('lr-room-card')).toBeNull();
    fireEvent.click(await screen.findByTestId('route-end'));
    expect(view()).toBe('find'); expect(screen.queryByTestId('route-card')).toBeNull();
  });
  it('on arrival offers Done and Play again, and no "Go there"; Done goes back to find', () => {
    a11yStore.set({ lowReach: true });
    const frames = new Map<number, FrameRequestCallback>(); let next = 0; let now = 0;
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { frames.set(++next, callback); return next; });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(id => { frames.delete(id); });
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    const run = () => { for (let i = 0; i < 40; i += 1) act(() => { now += 5000; const due = [...frames.values()]; frames.clear(); due.forEach(callback => callback(now)); }); };
    mount(); openRoom(LIBRARY); goThere(); run();
    const main = () => screen.getByTestId('route-toggle');
    expect(main().getAttribute('aria-label')).toBe('Done');
    expect(screen.queryByRole('button', { name: 'Go there' })).toBeNull();
    fireEvent.click(screen.getByTestId('route-replay'));
    expect(main().getAttribute('aria-label')).toBe('Pause route playback');
    run(); fireEvent.click(main());
    expect(view()).toBe('find'); expect(screen.queryByTestId('route-card')).toBeNull();
    vi.restoreAllMocks();
  });
  it('Move the map opens the pad with Back, and Back returns to the button', () => {
    mount(); const strip = turnOn();
    fireEvent.click(within(strip).getByTestId('lr-move'));
    expect(view()).toBe('move'); expect(within(strip).getByTestId('map-pad')).toBeTruthy(); expect(within(strip).getByTestId('language-switch')).toBeTruthy();
    fireEvent.click(within(strip).getByTestId('lr-back'));
    expect(view()).toBe('find');
  });
  it('Start over clears the search and the place', () => {
    mount(); const strip = turnOn();
    fireEvent.change(within(strip).getByTestId('lr-search'), { target: { value: 'lab' } });
    fireEvent.click(within(strip).getByTestId('lr-start-over'));
    expect((within(strip).getByTestId('lr-search') as HTMLInputElement).value).toBe(''); expect(view()).toBe('find');
  });
  it('switches the directions as text off from the accessibility panel', async () => {
    mount(); turnOn(); openRoom(LIBRARY); goThere();
    await screen.findByTestId('route-toggle');
    expect(screen.getByTestId('route-card').querySelector('.route-captions')).toBeTruthy();
    act(() => a11yStore.set({ captions: false }));
    expect(screen.getByTestId('route-card').querySelector('.route-captions')).toBeNull();
  });
});

describe('room stepping', () => {
  const stepAll = (total: number) => {
    const positions: number[] = [];
    for (let i = 0; i < total; i++) { fireEvent.click(screen.getByTestId('step-next')); const match = /(\d+) of (\d+)\./.exec(live()); positions.push(Number(match?.[1])); }
    return positions;
  };
  it('steps through every curated room of the floor (15 by default), announces each one and wraps around', () => {
    mount(); turnOn(); fireEvent.click(screen.getByTestId('lr-move'));
    expect(screen.getByTestId('step-select').hasAttribute('disabled')).toBe(true);
    const positions = stepAll(15);
    expect(positions).toEqual(Array.from({ length: 15 }, (_, i) => i + 1));
    expect(live()).toMatch(/Highlighted: .+, G-\d+\. 15 of 15\./);
    fireEvent.click(screen.getByTestId('step-next')); expect(live()).toMatch(/1 of 15\./);
    fireEvent.click(screen.getByTestId('step-previous')); expect(live()).toMatch(/15 of 15\./);
    expect(screen.getByTestId('step-readout').textContent).toMatch(/G-\d+/);
  });
  it('never steps on a service room by default, while the search still lists and finds the listed ones (and not the hidden ones)', () => {
    mount(); const strip = turnOn();
    expect(within(strip).getByTestId('lr-count').textContent).toBe('30 rooms');
    fireEvent.change(within(strip).getByTestId('lr-search'), { target: { value: 'Valve' } });
    expect(within(strip).getByTestId('lr-room-list').querySelectorAll('[data-room-id="B03-GF-G-10"]').length).toBe(0); // Valve Room is hidden from lists (D061)
    fireEvent.change(within(strip).getByTestId('lr-search'), { target: { value: 'Kitchen' } });
    expect(within(strip).getByTestId('lr-room-list').querySelectorAll('[data-room-id="B03-GF-G-20"]').length).toBe(0); // Kitchen is hidden from lists (D061 amendment 2026-12-21)
    fireEvent.change(within(strip).getByTestId('lr-search'), { target: { value: 'Service' } });
    expect(within(strip).getByTestId('lr-room-list').querySelectorAll('[data-room-id="B03-GF-G-19"]').length).toBe(1);
    fireEvent.click(screen.getByTestId('lr-move'));
    expect(screen.getByTestId('step-next').hasAttribute('disabled')).toBe(true);
    expect(screen.getByTestId('step-readout').textContent).toMatch(/No rooms to step/);
  });
  it('an empty curated floor disables Previous and Next and says why', () => {
    const none = defaultSteppingCuration(); for (const key of Object.keys(none.GF.categories) as (keyof typeof none.GF.categories)[]) none.GF.categories[key] = false;
    render(<WayfindingApp floorData={floor} graph={graph} contents={contents} audioService={audio()} settings={{ captionsEnabled: true, voiceEnabled: true, brailleEnabled: false, signsEnabled: false, lowReachStripHeight: 45, lowReachStepping: none }} />);
    turnOn(); fireEvent.click(screen.getByTestId('lr-move'));
    expect(screen.getByTestId('step-next').hasAttribute('disabled')).toBe(true); expect(screen.getByTestId('step-previous').hasAttribute('disabled')).toBe(true);
    expect(screen.getByTestId('step-readout').textContent).toContain('No rooms are set up for stepping on this floor');
    expect(screen.getByTestId('step-next').getAttribute('aria-describedby')).toBe('lr-step-readout');
  });
  it('an include override adds a (listed) service room and an exclude override removes an office from the walk', () => {
    const custom = defaultSteppingCuration(); custom.GF.overrides = { 'B03-GF-G-15': 'exclude', 'B03-GF-G-19': 'include' };
    render(<WayfindingApp floorData={floor} graph={graph} contents={contents} audioService={audio()} settings={{ captionsEnabled: true, voiceEnabled: true, brailleEnabled: false, signsEnabled: false, lowReachStripHeight: 45, lowReachStepping: custom }} />);
    turnOn(); fireEvent.click(screen.getByTestId('lr-move'));
    const names: string[] = [];
    for (let i = 0; i < 15; i++) { fireEvent.click(screen.getByTestId('step-next')); names.push(screen.getByTestId('step-readout').textContent!); }
    expect(live()).toMatch(/15 of 15\./);
    expect(names.some(name => name.includes('G-19'))).toBe(true); expect(names.some(name => name.includes('G-15'))).toBe(false);
  });
  it('follows the search and filter of the search', () => {
    mount(); const strip = turnOn();
    fireEvent.change(within(strip).getByTestId('lr-search'), { target: { value: 'toilets' } });
    const count = Number(within(strip).getByTestId('lr-count').textContent!.split(' ')[0]);
    fireEvent.click(screen.getByTestId('lr-move'));
    const positions = stepAll(count);
    expect(positions).toEqual(Array.from({ length: count }, (_, i) => i + 1));
    expect(live()).toContain(`${count} of ${count}.`);
  });
  it('Select opens the highlighted room card in the strip and clears the highlight', () => {
    mount(); turnOn(); fireEvent.click(screen.getByTestId('lr-move'));
    fireEvent.click(screen.getByTestId('step-next')); fireEvent.click(screen.getByTestId('step-next'));
    const name = screen.getByTestId('step-readout').textContent!.split(' · ')[0];
    fireEvent.click(screen.getByTestId('step-select'));
    const card = screen.getByTestId('lr-room-card');
    expect(within(card).getByRole('heading', { name }).textContent).toBe(name);
    fireEvent.click(within(card).getByRole('button', { name: 'Close' }));
    expect(view()).toBe('move'); expect(screen.getByTestId('step-select').hasAttribute('disabled')).toBe(true);
  });
  it('the pad buttons are real named buttons in a labelled group', () => {
    mount(); turnOn(); fireEvent.click(screen.getByTestId('lr-move'));
    const pad = screen.getByTestId('map-pad');
    expect(pad.getAttribute('role')).toBe('group');
    const names = within(pad).getAllByRole('button').map(button => button.getAttribute('aria-label') ?? button.textContent);
    expect(names).toEqual(['Turn left', 'Move map up', 'Turn right', 'Move map left', 'Move map down', 'Move map right', 'Closer', 'Further', 'Whole map']);
    expect(document.querySelector('[role="application"]')).toBeNull();
  });
});
