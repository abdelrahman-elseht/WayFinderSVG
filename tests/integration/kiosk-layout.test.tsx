// @vitest-environment jsdom
// Covers D042 in apps/web/components/WayfindingApp.tsx: the map screen carries no legend, status strip, floor overview or empty-state card;
// the floor switch sits in the map's bottom row (D049: bottom-right, beside the route bar and the Low reach and accessibility buttons); the status and notice texts are gone (user instruction, D042); the directory starts closed.
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { FloorData, RoomContent } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { syntheticCorner } from '../fixtures/routing';
import floorJson from '../../data/buildings/B03/GF.json';
import contentJson from '../../content/B03/GF.json';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => () => <div /> }));
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function renderApp() {
  const floor = structuredClone(floorJson) as unknown as FloorData;
  const audio = { speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true };
  return render(<WayfindingApp floorData={floor} graph={syntheticCorner()} contents={contentJson as RoomContent[]} audioService={audio} />);
}

it('has none of the removed blocks on the map screen', () => {
  const { container } = renderApp();
  for (const selector of ['.map-legend', '.app-footer', '.map-topline', '.map-welcome', '.map-bottom', '.map-evidence']) expect(container.querySelector(selector), selector).toBeNull();
  for (const text of ['Floor overview', 'Room marker', 'Drag to move the map', 'Select a room to view details', 'B03 / GROUND FLOOR']) expect(screen.queryByText(text), text).toBeNull();
});

it('keeps the floor switch out of the header and puts it in the map bottom row (D049)', () => {
  const { container } = renderApp();
  const header = screen.getByRole('banner');
  expect(within(header).queryByTestId('floor-select')).toBeNull();
  expect(within(header).queryByTestId('floor-name')).toBeNull();
  expect(within(header).getByTestId('reset-kiosk')).toBeTruthy();
  const row = container.querySelector('.map-workspace > .map-bottom-row')!;
  expect(row).not.toBeNull();
  expect(within(row as HTMLElement).getByTestId('floor-name').textContent).toBe('Ground Floor');
  const select = within(row as HTMLElement).getByTestId('floor-select');
  expect(select.getAttribute('aria-label')).toBe('Floor');
  // The switch is the last item of the row (bottom-right), after the route dock that fills the space between.
  expect(row.lastElementChild!.classList.contains('map-floor-switch')).toBe(true);
  expect(row.querySelector('.route-dock')).not.toBeNull();
  // Low reach and the accessibility button keep the bottom-left corner.
  expect(screen.getByTestId('low-reach-toggle')).toBeTruthy(); expect(screen.getByTestId('a11y-button')).toBeTruthy();
});

it('keeps the floor switch usable by keyboard and in Arabic', () => {
  renderApp();
  const select = screen.getByTestId('floor-select') as HTMLSelectElement;
  select.focus(); expect(document.activeElement).toBe(select);
  fireEvent.click(screen.getByTestId('language-toggle'));
  expect(screen.getByTestId('floor-name').textContent).not.toBe('Ground Floor');
});

it('carries no status or notice text (removed on the user\'s instruction, D042)', () => {
  const { container } = renderApp();
  for (const text of ['Outlines under review', 'Source-based floor plan', 'Kiosk position not configured', 'Physical accessibility has not been verified.']) expect(screen.queryByText(text), text).toBeNull();
  expect(container.querySelector('.campus-tag,.notices-button,.notices-panel')).toBeNull();
});

it('starts with the directory drawer closed and opens it from its tab', () => {
  const { container } = renderApp();
  const tab = container.querySelector('.directory-toggle')!;
  expect(container.querySelector('.directory-shell')!.classList.contains('is-collapsed')).toBe(true);
  expect(tab.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(tab);
  expect(container.querySelector('.directory-shell')!.classList.contains('is-collapsed')).toBe(false);
});
