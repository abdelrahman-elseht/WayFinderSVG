// @vitest-environment jsdom
// The screen of the map paths editor (D170): jobs, saving and publishing, leaving a floor, and typed positions.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import AdminFloorView from '../../apps/web/components/admin/AdminFloorView';
import { PREVIEW_GRAPHS, PREVIEW_READY } from '../../apps/web/components/admin/preview/messages';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); window.localStorage.clear(); });

async function setup() {
  const graph = { nodes: [{ id: 'west', floorId: 'GF', type: 'junction', point: [10, 10] }], edges: [], walls: [], navigableAreas: [] };
  const loaded = { revision: 'r', graph, runtimeGraph: graph, evidence: [], candidates: [], config: {}, spines: [], floor: { floor: { id: 'GF', viewBox: [0, 0, 100, 100], mapAsset: '/map.svg' }, rooms: [] } };
  const actions: string[] = [];
  vi.stubGlobal('fetch', vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method) actions.push(JSON.parse(String(init.body)).action);
    return Promise.resolve({ ok: true, json: async () => !init?.method ? loaded : actions.at(-1) === 'preview' ? { valid: true, graph: { nodes: ['checked'] }, floor: { checked: true } } : { candidate: 'draft-1' } });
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

  it('previews the checked paths, checking first, and saves or publishes nothing until asked', async () => {
    const { actions, move } = await setup();
    expect(screen.queryByTestId('paths-preview-open')).toBeNull();
    move();
    fireEvent.click(screen.getByTestId('paths-preview-open'));
    await screen.findByTestId('preview-frame');
    expect(actions).toEqual(['preview']);
    fireEvent.keyDown(document.body, { key: 'ArrowRight' }); // the map behind the preview stays as it is
    const frame = screen.getByTestId('preview-frame') as HTMLIFrameElement;
    const posted = vi.spyOn(frame.contentWindow!, 'postMessage');
    fireEvent(window, new MessageEvent('message', { source: frame.contentWindow, origin: window.location.origin, data: { type: PREVIEW_READY } }));
    expect(posted.mock.calls[0][0]).toEqual({ type: PREVIEW_GRAPHS, graphs: { GF: { graph: { nodes: ['checked'] }, floorData: { checked: true } } } });
    fireEvent.click(screen.getByTestId('preview-back'));
    fireEvent.click(screen.getByTestId('paths-preview-open'));
    await screen.findByTestId('preview-frame');
    expect(actions).toEqual(['preview']);
    fireEvent.click(screen.getByTestId('preview-publish'));
    await waitFor(() => expect(actions).toEqual(['preview', 'save']));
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
