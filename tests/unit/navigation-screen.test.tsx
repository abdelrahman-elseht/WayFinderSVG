// @vitest-environment jsdom
// The screen of the map paths editor (D170): jobs, saving and publishing, leaving a floor, and typed positions.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import AdminFloorView from '../../apps/web/components/admin/AdminFloorView';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.localStorage.clear(); });

async function setup() {
  const graph = { nodes: [{ id: 'west', floorId: 'GF', type: 'junction', point: [10, 10] }], edges: [], walls: [], navigableAreas: [] };
  const loaded = { revision: 'r', graph, runtimeGraph: graph, evidence: [], candidates: [], config: {}, spines: [], floor: { floor: { id: 'GF', viewBox: [0, 0, 100, 100], mapAsset: '/map.svg' }, rooms: [] } };
  const actions: string[] = [];
  vi.stubGlobal('fetch', vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method) actions.push(JSON.parse(String(init.body)).action);
    return Promise.resolve({ ok: true, json: async () => init?.method ? { candidate: 'draft-1' } : loaded });
  }));
  render(<AdminFloorView />);
  const point = await screen.findByRole('button', { name: 'Point west' });
  const move = () => { fireEvent.keyDown(point, { key: 'Enter' }); fireEvent.keyDown(screen.getByRole('application'), { key: 'ArrowRight' }); };
  return { actions, move };
}

describe('map paths editor screen', () => {
  it('saves for later on Ctrl+S and never publishes', async () => {
    const { actions, move } = await setup();
    fireEvent.keyDown(window, { key: 's', ctrlKey: true });
    expect(actions).toEqual([]);
    move();
    fireEvent.keyDown(window, { key: 's', ctrlKey: true });
    await waitFor(() => expect(actions).toEqual(['draft']));
    expect(actions).not.toContain('save');
  });

  it('asks before a floor with unsaved work is left', async () => {
    const { move } = await setup();
    move();
    fireEvent.click(screen.getByRole('button', { name: 'First' }));
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Stay' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'Ground', pressed: true })).toBeTruthy();
  });

  it('shows only the controls of the chosen job, and Publish only after a change', async () => {
    await setup();
    expect(screen.queryByRole('button', { name: 'Publish' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Join two places/ }));
    expect(screen.getByRole('button', { name: 'Join these points' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Start drawing' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Place it on the map' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Fix a blocked way/ })).toBeNull();
  });

  it('applies a typed position on Enter, not at every keystroke', async () => {
    await setup();
    const point = screen.getByRole('button', { name: 'Point west' });
    fireEvent.keyDown(point, { key: 'Enter' });
    const x = screen.getByLabelText('Point X');
    fireEvent.change(x, { target: { value: '45' } });
    expect(point.getAttribute('cx')).toBe('10');
    fireEvent.keyDown(x, { key: 'Enter' });
    expect(screen.getByRole('button', { name: 'Point west' }).getAttribute('cx')).toBe('45');
  });
});
