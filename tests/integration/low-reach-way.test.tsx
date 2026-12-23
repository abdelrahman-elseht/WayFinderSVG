// @vitest-environment jsdom
// Ownership: the Low reach way view across floors through the real WayfindingApp: the wheelchair card takes the lift without asking while Low reach
// alone asks, a route that cannot be made says why in the visitor's language, and the find view holds the verified-accessible-routes toggle.
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FloorBundle, NavigationGraph, RoomContent } from '@wayfinding/map-engine';
import { validateFloorBundle } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import { closureWords } from '../../apps/web/components/closures/closure-text';
import { multiFloorNavigation } from '../../apps/web/lib/multi-floor-navigation';
import { otherLanguage } from '../fixtures/main-screen';
import gf from '../../data/buildings/B03/GF.json'; import gfGraph from '../../data/buildings/B03/GF.graph.json'; import gfContent from '../../content/B03/GF.json';
import first from '../../data/buildings/B03/01.json'; import firstGraph from '../../data/buildings/B03/01.graph.json'; import firstContent from '../../content/B03/01.json';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => function MapStandIn() { return <div data-testid="floor-map" />; } }));
beforeEach(() => { a11yStore._resetForTests(); vi.stubGlobal('matchMedia', () => ({ matches: false })); });
afterEach(() => { cleanup(); a11yStore._resetForTests(); vi.unstubAllGlobals(); });

const F11 = (first as unknown as { rooms: { id: string; code: string }[] }).rooms.find(room => room.code === 'F-11')!.id;
function mount(edit: (graph: NavigationGraph) => NavigationGraph = graph => graph) {
  const bundles: FloorBundle[] = [
    validateFloorBundle(structuredClone(gf), structuredClone(gfGraph), structuredClone(gfContent), { allowUnsafeGeometry: true }),
    validateFloorBundle(structuredClone(first), structuredClone(firstGraph), structuredClone(firstContent), { allowUnsafeGeometry: true }),
  ];
  render(<WayfindingApp floorData={bundles[0].floorData} graph={bundles[0].graph} contents={bundles[0].contents as RoomContent[]} floorBundles={bundles}
    routeGraph={edit(multiFloorNavigation(bundles))} floorOptions={bundles.map(bundle => bundle.floorData.floor)}
    audioService={{ speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true }} />);
}
const noLift = (graph: NavigationGraph) => ({ ...graph, edges: graph.edges.filter(edge => !(edge.id.startsWith('vertical-') && edge.pathType === 'elevator')) });
const lowReach = () => act(() => { a11yStore.set({ lowReach: true }); });
const wheelchair = () => { act(() => { a11yStore.toggleCard('wheelchair'); }); if (!a11yStore.get().lowReach) lowReach(); };
const go = () => fireEvent.change(screen.getByTestId('destination-select'), { target: { value: F11 } });
const strip = () => screen.getByTestId('low-reach-strip');

describe('Low reach across floors', () => {
  it('asks lift or escalator in Low reach alone', async () => {
    mount(); lowReach(); go();
    expect(await within(strip()).findByTestId('way-choice')).toBeTruthy();
  });
  it('takes the lift without asking with the wheelchair card', async () => {
    mount(); wheelchair(); go();
    await waitFor(() => expect(strip().textContent).toMatch(/Take the [a-z ]*lift/i));
    expect(screen.queryByTestId('way-choice')).toBeNull(); expect(strip().textContent).not.toMatch(/escalator/i);
  });
  it('says why there is no route, in the visitor\'s language', async () => {
    mount(noLift); wheelchair(); go();
    await waitFor(() => expect(within(strip()).getByTestId('route-card').textContent).toContain(closureWords('en').noLift));
    fireEvent.click(otherLanguage());
    expect(within(strip()).getByTestId('route-card').textContent).toContain(closureWords('ar').noLift);
  });
  it('gives the reason of the route itself when the accessible filter leaves none', async () => {
    mount(); lowReach();
    const toggle = within(strip()).getByTestId('lr-accessible');
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(strip().querySelector('[data-room-id="B03-GF-G-24"]')!);
    fireEvent.click(within(strip()).getByRole('button', { name: 'Go there' }));
    const card = await within(strip()).findByTestId('route-card');
    await waitFor(() => expect(card.className).toContain('failed'));
    expect(card.querySelector('.route-reason')!.textContent!.length).toBeGreaterThan(10);
  });
});
