// @vitest-environment jsdom
// D-academy-6: a screen in the hand has no Low reach: no button, no strip, and the wheelchair card only means "always by lift".
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { FloorData, RoomContent } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import { liftOnly } from '../../apps/web/components/a11y/cards-model';
import { syntheticCorner } from '../fixtures/routing';
import floorJson from '../../data/buildings/B03/GF.json';
import contentJson from '../../content/B03/GF.json';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/dynamic', () => ({ default: () => () => <div /> }));
beforeEach(() => { a11yStore._resetForTests(); globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver; });
afterEach(() => { cleanup(); a11yStore._resetForTests(); vi.unstubAllGlobals(); });

const mount = (width: number) => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: Number(/max-width: (\d+)px/.exec(query)?.[1] ?? 0) >= width, addEventListener: () => {}, removeEventListener: () => {} }));
  const audio = { speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true };
  render(<WayfindingApp floorData={structuredClone(floorJson) as unknown as FloorData} graph={syntheticCorner()} contents={contentJson as RoomContent[]} audioService={audio} />);
};
const strip = () => document.querySelector('.wayfinding-app[data-low-reach]');

it.each([[390, false], [768, true], [1080, true]])('at %i px wide Low reach exists: %s', (width, exists) => {
  mount(width);
  expect(!!screen.queryByTestId('low-reach-toggle')).toBe(exists);
  act(() => a11yStore.set({ lowReach: true }));
  expect(!!strip()).toBe(exists);
});

it('keeps the wheelchair card in the hand as the lift rule, without Low reach', async () => {
  mount(390);
  fireEvent.click(screen.getByTestId('a11y-button'));
  await vi.waitFor(() => expect(document.querySelector('[data-card=wheelchair] .qa-card-hit')).toBeTruthy(), 10_000);
  expect(document.body.textContent).toContain('Changing floor is always by lift.');
  expect(document.body.textContent).not.toContain('Buttons move down within reach');
  fireEvent.click(document.querySelector('[data-card=wheelchair] .qa-card-hit')!);
  expect(liftOnly(a11yStore.getCards())).toBe(true);
  expect(a11yStore.get().lowReach).toBe(false);
  expect(strip()).toBeNull();
});

it('a screen in the hand has its own wheelchair button: one tap for lift routes, another to end them (D-academy-6)', () => {
  mount(390);
  const button = screen.getByTestId('wheelchair-button');
  expect(button.getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(button);
  expect(button.getAttribute('aria-pressed')).toBe('true');
  expect(liftOnly(a11yStore.getCards())).toBe(true);
  expect(strip()).toBeNull();
  expect(button.parentElement!.textContent).toContain('Changing floor is always by lift.');
  fireEvent.click(button);
  expect(liftOnly(a11yStore.getCards())).toBe(false);
  expect(button.parentElement!.textContent).toContain('Lift only is off.');
  cleanup(); mount(1080);
  expect(screen.queryByTestId('wheelchair-button')).toBeNull();
});

it('on a kiosk, closing Low reach takes the wheelchair card off, and the card brings both back (D-academy-6)', () => {
  mount(1080);
  act(() => a11yStore.toggleCard('wheelchair'));
  expect([!!strip(), liftOnly(a11yStore.getCards())]).toEqual([true, true]);
  fireEvent.click(screen.getByTestId('low-reach-toggle'));
  expect([!!strip(), liftOnly(a11yStore.getCards())]).toEqual([false, false]);
  act(() => a11yStore.toggleCard('wheelchair'));
  expect([!!strip(), liftOnly(a11yStore.getCards())]).toEqual([true, true]);
});
