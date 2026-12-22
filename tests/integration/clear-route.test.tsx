// @vitest-environment jsdom
// Ownership: the side panel's "Clear route" button: written out, and there only while there is a route to clear.
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Floor, NavigationGraph, RoomContent } from '@wayfinding/map-engine';
import floorData from '../../data/buildings/B03/GF.json';
import graphData from '../../data/buildings/B03/GF.graph.json';
import contents from '../../content/B03/GF.json';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { openPlanning } from '../fixtures/main-screen';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => () => null }));
const floor = structuredClone(floorData) as unknown as Parameters<typeof WayfindingApp>[0]['floorData'];
beforeEach(() => { window.history.replaceState(null, '', '/'); });
afterEach(() => cleanup());

describe('Clear route', () => {
  it('appears with a destination, says what it does, and goes away once used', () => {
    render(<WayfindingApp floorData={floor} graph={graphData as unknown as NavigationGraph} contents={contents as RoomContent[]} />);
    openPlanning();
    expect(screen.queryByRole('button', { name: 'Clear route' })).toBeNull();
    const select = screen.getByTestId('destination-select') as HTMLSelectElement;
    fireEvent.change(select, { target: { value: 'B03-GF-G-05' } });
    const clear = screen.getByRole('button', { name: 'Clear route' });
    expect(clear.textContent).toBe('Clear route');
    fireEvent.click(clear);
    expect(select.value).toBe('');
    expect(screen.queryByRole('button', { name: 'Clear route' })).toBeNull();
  });
});
