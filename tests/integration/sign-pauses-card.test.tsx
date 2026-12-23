// @vitest-environment jsdom
// Ownership: opening the sign-language dialog pauses the card's voice, on every surface the card is shown on (WayfindingApp.tsx).
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FloorData, NavigationGraph, RoomContent } from '@wayfinding/map-engine';
import { WayfindingApp } from '../../apps/web/components/WayfindingApp';
import { a11yStore } from '../../apps/web/components/a11y/a11y-store';
import floor from '../../data/buildings/B03/GF.json';
import graph from '../../data/buildings/B03/GF.graph.json';
import contents from '../../content/B03/GF.json';
import { openPlaces } from '../fixtures/main-screen';

const layout = vi.hoisted(() => ({ phone: false }));
vi.mock('../../apps/web/components/phone/usePhoneLayout', () => ({ usePhoneLayout: () => layout.phone }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
// The map and other lazy parts are stubs; the phone's sheet is the real one.
vi.mock('next/dynamic', async () => {
  const { PhoneSheet } = await import('../../apps/web/components/phone/PhoneSheet');
  return { default: (load: () => unknown) => String(load).includes('PhoneSheet') ? PhoneSheet : () => <div /> };
});
beforeAll(() => { globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver; });
afterEach(() => { cleanup(); layout.phone = false; a11yStore.set({ voiceMuted: false, lowReach: false }); });

const ROOM = 'B03-GF-G-28';
const video = (contents as RoomContent[]).map(item => item.id === ROOM ? { ...item, signLanguageVideo: { url: '/media/sign.mp4' } } : item);

describe('the sign-language dialog pauses the card voice', () => {
  it.each(['card', 'low reach', 'phone'] as const)('%s', surface => {
    layout.phone = surface === 'phone'; if (surface === 'low reach') a11yStore.set({ lowReach: true });
    const audio = { speak: vi.fn(), stop: vi.fn(), setMuted: vi.fn(), isSupported: () => true };
    render(<WayfindingApp floorData={floor as unknown as FloorData} graph={graph as unknown as NavigationGraph} contents={video} audioService={audio} />);
    if (surface === 'card') { openPlaces(); fireEvent.click(screen.getByTestId('room-directory').querySelector(`[data-room-id="${ROOM}"]`)!); }
    if (surface === 'low reach') fireEvent.click(screen.getByTestId('lr-room-list').querySelector(`[data-room-id="${ROOM}"]`)!);
    if (surface === 'phone') { fireEvent.click(screen.getByTestId('phone-where')); fireEvent.click(screen.getByRole('button', { name: 'All places' })); fireEvent.click(screen.getByTestId('phone-search').querySelector(`[data-room-id="${ROOM}"]`)!); }
    const card = () => screen.getByTestId('room-details');
    if (card().getAttribute('data-tts-state') !== 'playing') fireEvent.click(screen.getByTestId('tts-toggle'));
    expect(card().getAttribute('data-tts-state')).toBe('playing');
    const spoken = audio.speak.mock.calls.length, stopped = audio.stop.mock.calls.length;
    fireEvent.click(screen.getByTestId('sign-language-action'));
    expect(screen.getByRole('dialog', { name: /./ })).toBeTruthy();
    expect(card().getAttribute('data-tts-state')).toBe('paused'); expect(audio.stop.mock.calls.length).toBeGreaterThan(stopped);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(card().getAttribute('data-tts-state')).toBe('paused'); expect(audio.speak).toHaveBeenCalledTimes(spoken);
  });
});
