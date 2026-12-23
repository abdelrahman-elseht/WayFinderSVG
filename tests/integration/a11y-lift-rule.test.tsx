// @vitest-environment jsdom
// The wheelchair card's lift rule (a11y/cards-model.ts): a route to another floor takes the lift without asking, and never the escalator instead.
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FloorBundle, NavigationGraph, RoomContent } from '@wayfinding/map-engine';
import { validateFloorBundle } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import { NO_LIFT_ROUTE } from '../../apps/web/components/a11y/cards-model';
import { multiFloorNavigation } from '../../apps/web/lib/multi-floor-navigation';
import gf from '../../data/buildings/B03/GF.json'; import gfGraph from '../../data/buildings/B03/GF.graph.json'; import gfContent from '../../content/B03/GF.json';
import first from '../../data/buildings/B03/01.json'; import firstGraph from '../../data/buildings/B03/01.graph.json'; import firstContent from '../../content/B03/01.json';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => function MapStandIn() { return <div data-testid="floor-map" />; } }));
vi.mock('@react-three/drei', () => ({ Html: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
beforeEach(() => { a11yStore._resetForTests(); vi.stubGlobal('matchMedia', () => ({ matches: false })); globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver; });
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
const wheelchair = () => act(() => { a11yStore.toggleCard('wheelchair'); });
const go = () => fireEvent.change(screen.getByTestId('destination-select'), { target: { value: F11 } });
// The wheelchair card also turns Low reach on, where the route is shown in the strip and not in the route card.
const shown = () => document.querySelector('.wayfinding-app')!.textContent ?? '';
const dialog = () => screen.queryByTestId('transition-choice-dialog');

describe('lift rule', () => {
  it('without the card the visitor is asked, also in Low reach alone', async () => {
    mount(); act(() => { a11yStore.set({ lowReach: true }); }); go();
    expect(await screen.findByTestId('transition-choice-dialog')).toBeTruthy();
  });
  it('with the card the route takes the lift without asking, and switching the card off does not ask in the middle of it', async () => {
    mount(); wheelchair(); go();
    await waitFor(() => expect(shown()).toMatch(/Take the elevator/i));
    expect(dialog()).toBeNull(); expect(shown()).not.toMatch(/Take the escalator/i);
    wheelchair();
    expect(shown()).toMatch(/Take the elevator/i); expect(dialog()).toBeNull(); expect(shown()).not.toMatch(/Take the escalator/i);
  });
  it('closes the open question when the card is turned on', async () => {
    mount(); go(); await screen.findByTestId('transition-choice-dialog');
    wheelchair();
    await waitFor(() => expect(shown()).toMatch(/Take the elevator/i));
    expect(dialog()).toBeNull(); expect(shown()).not.toMatch(/Take the escalator/i);
  });
  it('says that no lift route is mapped and never uses the escalator instead', async () => {
    mount(graph => ({ ...graph, edges: graph.edges.filter(edge => !(edge.id.startsWith('vertical-') && edge.pathType === 'elevator')) }));
    wheelchair(); go();
    await waitFor(() => expect(document.querySelector('.lr-strip')!.textContent).toContain(NO_LIFT_ROUTE.en));
    expect(shown()).not.toMatch(/Take the e(le|sca)/i); expect(dialog()).toBeNull();
  });
});
