// @vitest-environment jsdom
// Ownership: the first page of the Content studio (components/admin/home) and the Reports page frame: only real facts, each line opens its page and item.
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Floor, Room, RoomContent } from '@wayfinding/map-engine';
import CmsEditor from '../../apps/web/components/admin/CmsEditor';
import { CURATION_ROOMS } from '../../apps/web/lib/low-reach-room-ids';
import { emptyVenue, stableText, type VenueData } from '../../apps/web/lib/venue';
import type { VenueAdminState } from '../../apps/web/lib/venue-admin';
import floor from '../../data/buildings/B03/GF.json';

vi.mock('next/dynamic', () => ({ default: () => () => null }));
const rooms = floor.rooms.slice(0, 2) as Room[];
const text = (room: Room, ready: boolean): RoomContent => ({ id: room.contentRef, description: { en: ready ? 'a' : '', ar: ready ? 'b' : '' }, placeholder: false, image: null, imageAlt: { en: '', ar: '' } });
const contents = rooms.map(room => text(room, true));
const now = Date.parse('2026-12-22T10:00:00Z');
const state = (draft: VenueData = emptyVenue(), published: VenueData = emptyVenue()): VenueAdminState => ({ draft, published, closures: [], revision: 'a'.repeat(64), closuresRevision: 'c'.repeat(64), unpublished: stableText(draft) !== stableText(published), passwordIsShort: false, now, listeningSince: now, screens: [] });
const mount = (props: Partial<React.ComponentProps<typeof CmsEditor>> = {}) => render(<CmsEditor floorId="GF" rooms={rooms} floor={floor.floor as Floor} contents={contents} published={contents} revision={'a'.repeat(64)} initialTab="home" venue={{ initial: state(), rooms: CURATION_ROOMS }} {...props} />);
const empty = { draft: [], published: [], rooms: [] };
const answer = vi.fn(async (url: string) => Response.json(url.includes('/settings') ? { draft: {}, published: {} } : empty));
beforeEach(() => { window.history.replaceState(null, '', '/cms'); vi.stubGlobal('fetch', answer); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('the first page', () => {
  it('says calmly that there is nothing to do, and offers the usual actions', async () => {
    mount();
    await waitFor(() => expect(screen.getByText('Nothing needs you right now.')).toBeTruthy());
    expect(screen.getByText('Everything is published.')).toBeTruthy();
    expect(screen.getByTestId('home-go-closures').textContent).toContain('Nothing is closed');
    fireEvent.click(screen.getByTestId('home-go-offers'));
    expect(screen.getByRole('tab', { selected: true }).id).toBe('cms-tab-offers');
    expect(new URLSearchParams(window.location.search).get('tab')).toBe('offers');
  });
  it('lists a room without text and opens that room', async () => {
    mount({ contents: [text(rooms[0], false), contents[1]] });
    const line = await screen.findByTestId('home-line-text-GF');
    expect(line.textContent).toContain('1 room needs text');
    fireEvent.click(line);
    expect(screen.getByRole('tab', { selected: true }).id).toBe('cms-tab-rooms');
    expect(screen.getByTestId(`room-${rooms[0].code}`).getAttribute('aria-pressed')).toBe('true');
  });
  it('lists an unpublished offer that does not show, and opens that offer', async () => {
    const draft = emptyVenue(); draft.offers = [{ id: 'o1', roomId: 'gone', title: { en: 'Sale', ar: '' }, details: { en: '', ar: '' }, image: null, firstDay: '2026-12-20', lastDay: '2026-12-30' }];
    mount({ venue: { initial: state(draft), rooms: CURATION_ROOMS } });
    expect(screen.getByTestId('home-line-offers-o1')).toBeTruthy();
    const attention = within(screen.getByTestId('home-attention')).getByTestId('home-line-offer-o1');
    expect(attention.textContent).toContain('Not shown');
    await act(async () => { fireEvent.click(attention); });
    expect(screen.getByRole('tab', { selected: true }).id).toBe('cms-tab-offers');
    expect(screen.getByTestId('offer-row-o1').getAttribute('aria-pressed')).toBe('true');
  });
  it('does not claim everything is fine when the other floors could not be read', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({}, { status: 503 })));
    mount();
    await waitFor(() => expect(screen.getByText('Not everything could be checked. Reload the page.')).toBeTruthy());
    expect(screen.queryByText('Nothing needs you right now.')).toBeNull();
    expect(screen.queryByText('Everything is published.')).toBeNull();
  });
});

describe('reports', () => {
  it('shows one language and says when nothing was counted', async () => {
    const report = { days: 7, from: '2026-12-16', to: '2026-12-22', timeZone: 'UTC', enabled: true, demo: false, dropped: 0, totals: { session: 0, 'route-start': 0, 'place-from-search': 0, 'qr-scan': 0, handoff: 0 }, searched: [], visited: [], qr: [], facilities: [], hours: Array.from({ length: 7 }, () => Array(24).fill(0)) };
    vi.stubGlobal('fetch', vi.fn(async () => Response.json(report)));
    mount({ initialTab: 'reports' });
    await waitFor(() => expect(screen.getByTestId('reports-empty')).toBeTruthy());
    expect(screen.getByTestId('venue-reports').textContent).not.toMatch(/[\u0600-\u06FF]/);
    expect(screen.getByRole('link', { name: 'Download CSV' }).getAttribute('href')).toBe('/api/admin/reports?days=7&format=csv');
    fireEvent.click(screen.getByRole('button', { name: '30 days' }));
    await waitFor(() => expect(screen.getByRole('link', { name: 'Download CSV' }).getAttribute('href')).toContain('days=30'));
  });
});
