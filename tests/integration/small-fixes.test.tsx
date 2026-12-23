// @vitest-environment jsdom
// Ownership: small visitor-facing fixes: the phone's route header and floor change, Low reach's search limit, and the idle ads' visible hint.
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PhoneSheet, type PhoneSheetProps } from '../../apps/web/components/phone/PhoneSheet';
import { MapPane } from '../../apps/web/components/low-reach/MapPane';
import AdLayer from '../../apps/web/components/ads/AdLayer';
import type { RouteStep } from '../../apps/web/lib/route-steps';

vi.mock('../../apps/web/components/low-reach/MapPad', async original => ({ ...await original<object>(), MapPad: () => null }));
afterEach(() => cleanup());

const step = (text: string): RouteStep => ({ kind: 'vertical', type: 'stairs', side: undefined, text: { en: text, ar: text }, voice: { en: text, ar: text }, nodeId: 'n', representative: null, run: 0, arc: 0, part: 0, frac: 1, nodeMs: 0, value: 5 }) as unknown as RouteStep;
const nothing = () => {};

describe('phone route', () => {
  it('names the destination floor as the destination, and says where you are and go next at a floor change', () => {
    const route: PhoneSheetProps['route'] = { state: 'ready', name: 'Lab', meta: 'First floor', floor: 'Ground floor', steps: [step('Take the stairs.')], index: 0, notes: [], change: { now: 'Ground floor', next: 'First floor' }, onStep: nothing, onEnd: nothing, onListen: null };
    render(<PhoneSheet language="en" herePoint={null} here="GF" startName="Entrance" startNote={null} notice={null} resume={null} floors={[]} query="" onQuery={nothing} places={[]} found={[]} content={() => undefined} floorRooms={() => []} selectedId={null} onShown={nothing} onPlace={nothing} accessibleOnly={false} onAccessibleOnly={nothing} card={null} route={route} ad={null} quick={null} offers={null} />);
    expect(screen.getByTestId('phone-step').querySelector('header small')!.textContent).toBe('Destination: First floor');
    expect(screen.getByTestId('phone-floor-change').textContent).toBe('Now: Ground floor, next: First floor');
  });
});

describe('Low reach', () => {
  const stepper = { language: 'en' as const, bridge: {} as never, reduced: false, onHome: nothing, highlightName: null, canStep: true, onPrevious: nothing, onNext: nothing, onSelect: nothing };
  it('says in Move the map that a search limits the rooms, and clears it', () => {
    const clear = vi.fn();
    const { rerender } = render(<MapPane {...stepper} search={{ query: 'lab', rooms: 1, onClear: clear }} />);
    expect(screen.getByTestId('step-search-limit').textContent).toContain('lab');
    expect(screen.getByTestId('step-search-limit').textContent).toMatch(/\b1 room\b/);
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' })); expect(clear).toHaveBeenCalledTimes(1);
    rerender(<MapPane {...stepper} search={null} />);
    expect(screen.queryByTestId('step-search-limit')).toBeNull();
  });
});

describe('idle ads', () => {
  it('say in both languages how to open the map, on screen, over the ad', async () => {
    const files = { load: async () => 'blob:one', release: nothing };
    render(<AdLayer ads={[{ id: 'one', kind: 'image', url: '/sample', durationSeconds: 5, name: 'Sample picture' }]} open reducedMotion onCovered={nothing} files={files} />);
    await act(async () => {}); fireEvent.load(document.querySelector('img')!);
    const hint = await screen.findByTestId('ad-hint');
    expect(hint.textContent).toContain('Touch to open the map');
    expect(hint.textContent).toContain('المس الشاشة لفتح الخريطة');
    expect(hint.closest('.sr-only')).toBeNull();
  });
});
