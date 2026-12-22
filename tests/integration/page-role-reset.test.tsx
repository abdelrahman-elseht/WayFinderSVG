// @vitest-environment jsdom
// Ownership: which pages reset by themselves (T004) and what a reset leaves in the address (T005), on the whole app with real floor data.
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FloorBundle } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import { DEFAULT_IDLE_MS } from '../../apps/web/lib/idle-controller';
import floor from '../../data/buildings/B03/GF.json';
import graph from '../../data/buildings/B03/GF.graph.json';
import content from '../../content/B03/GF.json';
import firstFloor from '../../data/buildings/B03/01.json';
import firstGraph from '../../data/buildings/B03/01.graph.json';
import firstContent from '../../content/B03/01.json';
import { shownFloor } from '../fixtures/main-screen';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => () => null }));
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const bundles = [{ floorData: floor, graph, contents: content }, { floorData: firstFloor, graph: firstGraph, contents: firstContent }] as unknown as FloorBundle[];
const selects = () => screen.getAllByRole('combobox') as HTMLSelectElement[];
const chosen = () => selects().some(select => select.value === 'B03-GF-G-05');
beforeEach(() => { vi.useFakeTimers(); a11yStore._resetForTests(); window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia; });
afterEach(() => { cleanup(); vi.useRealTimers(); a11yStore._resetForTests(); window.history.replaceState(null, '', '/'); });

async function chooseStartThenWait(address: string, homeFloorId?: string) {
  window.history.replaceState(null, '', address);
  render(<WayfindingApp floorBundles={bundles} homeFloorId={homeFloorId} />);
  const start = selects().find(select => [...select.options].some(option => option.value === 'B03-GF-G-05'))!;
  act(() => { fireEvent.change(start, { target: { value: 'B03-GF-G-05' } }); });
  expect(chosen()).toBe(true);
  await act(async () => { await vi.advanceTimersByTimeAsync(DEFAULT_IDLE_MS + 1000); });
}

describe('idle reset by page role', () => {
  it('resets a screen, and clears only the floor from its address', async () => {
    await chooseStartThenWait('/?screen=entrance&floor=01'); expect(chosen()).toBe(false); expect(window.location.search).toBe('?screen=entrance');
  });
  it('resets the page on localhost, as before', async () => { await chooseStartThenWait('/'); expect(chosen()).toBe(false); });
  it.each(['/q/atm-one', '/r?f=a&t=b', '/q/atm-one?screen=entrance'])('never resets a visitor page: %s', async address => {
    await chooseStartThenWait(address); expect(chosen()).toBe(true);
  });
  it('returns to the floor a fresh load shows', async () => {
    await chooseStartThenWait('/?screen=entrance', '01');
    expect(shownFloor()).toBe('01');
  });
});
