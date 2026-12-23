// @vitest-environment jsdom
// Ownership: the venue tabs of the Content studio (components/admin/venue): which show, the shared draft, Save draft, Publish, problems, and the settings tab.
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Floor, Room, RoomContent } from '@wayfinding/map-engine';
import CmsEditor from '../../apps/web/components/admin/CmsEditor';
import { VENUE_CMS_TABS } from '../../apps/web/components/admin/venue/venue-tabs';
import { VENUE_TABS } from '../../apps/web/components/admin/cms-tab-ids';
import { CURATION_ROOMS } from '../../apps/web/lib/low-reach-room-ids';
import { emptyVenue, stableText, type VenueData } from '../../apps/web/lib/venue';
import type { VenueAdminState } from '../../apps/web/lib/venue-admin';
import floor from '../../data/buildings/B03/GF.json';

vi.mock('next/dynamic', () => ({ default: () => () => null }));
const rooms = floor.rooms.slice(0, 1) as Room[];
const contents: RoomContent[] = [{ id: rooms[0].contentRef, description: { en: 'a', ar: 'b' }, placeholder: false, image: null, imageAlt: { en: '', ar: '' } }];
const now = Date.parse('2026-12-22T10:00:00Z');
const state = (draft: VenueData = emptyVenue(), published: VenueData = emptyVenue(), revision = 'a'): VenueAdminState => ({ draft, published, closures: [], revision: revision.repeat(64), closuresRevision: 'c'.repeat(64), unpublished: stableText(draft) !== stableText(published), passwordIsShort: false, now, listeningSince: now - 3_600_000, screens: [] });
const mount = (initial = state(), props: Partial<React.ComponentProps<typeof CmsEditor>> = {}) => render(<CmsEditor floorId="GF" rooms={rooms} floor={floor.floor as Floor} contents={contents} published={contents} revision={'a'.repeat(64)} initialTab="venue" venue={{ initial, rooms: CURATION_ROOMS }} {...props} />);
const seconds = () => screen.getByTestId('venue-idle-seconds') as HTMLInputElement;
const row = (name: string) => { const line = screen.getByTestId(`venue-row-${name}`); if (line.getAttribute('aria-expanded') !== 'true') fireEvent.click(line); };
const type = (value: string) => { row('idle'); fireEvent.change(seconds(), { target: { value } }); };
const button = (id: 'venue-save' | 'venue-publish') => screen.getByTestId(id) as HTMLButtonElement;
beforeEach(() => { window.history.replaceState(null, '', '/cms?floorId=GF'); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('venue tabs', () => {
  it('every tab id has its file; tabs that are not built stay out of the studio', () => {
    expect(VENUE_CMS_TABS.map(tab => tab.id)).toEqual(VENUE_TABS); mount();
    for (const tab of VENUE_CMS_TABS) expect(!!document.getElementById(`cms-tab-${tab.id}`), tab.id).toBe(tab.ready);
  });
  it('opens the rooms tab when an address names a tab that is not built', () => {
    const waiting = VENUE_CMS_TABS.find(tab => !tab.ready); if (!waiting) return;
    mount(state(), { initialTab: waiting.id }); expect(screen.getByRole('tab', { selected: true }).id).toBe('cms-tab-rooms');
  });
  it('shows one pair of save buttons, for the open tab', () => {
    mount(); expect(screen.queryByTestId('venue-publish')).toBeNull(); row('idle'); type('45'); expect(screen.getAllByRole('button', { name: /^Publish/ })).toHaveLength(1);
    fireEvent.click(document.getElementById('cms-tab-rooms')!); expect(screen.queryAllByRole('button', { name: /^Publish/ })).toHaveLength(0); // nothing on the room page has changed
  });
});

describe('the shared draft', () => {
  it('saves, then publishes, and says what visitors see', async () => {
    const sent: { action: string; draft: VenueData; revision: string }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => { const body = JSON.parse(String(init.body)); sent.push(body); return Response.json(state(body.draft, body.action === 'publish' ? body.draft : emptyVenue(), body.action === 'publish' ? 'e' : 'd')); }));
    mount(); type('45'); expect(screen.getByTestId('venue-unsaved')).toBeTruthy();
    await act(async () => { fireEvent.click(button('venue-save')); }); await waitFor(() => expect(screen.getByTestId('venue-unpublished')).toBeTruthy()); expect(screen.queryByTestId('venue-save')).toBeNull();
    await act(async () => { fireEvent.click(button('venue-publish')); }); await waitFor(() => expect(screen.queryByTestId('venue-unpublished')).toBeNull());
    expect(sent.map(item => [item.action, item.draft.settings.idleSeconds, item.revision[0]])).toEqual([['save', 45, 'a'], ['publish', 45, 'd']]);
  });
  it('keeps the edits and marks the tab when the server finds problems', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'Wrong zone', problems: [{ section: 'settings', field: 'timeZone', message: 'Wrong zone' }] }, { status: 422 })));
    mount(); row('zone'); fireEvent.change(screen.getByTestId('venue-time-zone'), { target: { value: 'Cairo' } });
    await act(async () => { fireEvent.click(button('venue-publish')); }); await waitFor(() => expect(screen.getByTestId('cms-problem-venue')).toBeTruthy());
    expect((screen.getByTestId('venue-time-zone') as HTMLInputElement).value).toBe('Cairo'); expect(screen.getAllByText('Wrong zone').length).toBe(2);
  });
});

describe('venue settings', () => {
  it('never puts a number outside 10 to 120 in the draft', () => {
    mount(); type('5'); expect(seconds().getAttribute('aria-invalid')).toBe('true'); expect(screen.queryByTestId('venue-unsaved')).toBeNull(); fireEvent.blur(seconds()); expect(seconds().value).toBe('20');
  });
  it('lists screens and points out a quiet one', () => {
    const published = emptyVenue(); published.points = [{ id: 'gate-1', floorId: 'GF', point: [0, 0], link: { edgeId: 'e', at: [0, 0] }, name: { en: 'Main gate', ar: 'البوابة' }, qr: false, screenId: 'gate', active: true }];
    mount({ ...state(published, published), screens: [{ id: 'hall', lastSeen: now - 60_000 }, { id: 'old', lastSeen: now - 20 * 60_000 }] }); row('screens');
    const rows = [...screen.getByTestId('venue-screens').children].map(row => [row.textContent, row.hasAttribute('data-quiet')] as const);
    expect(rows[0][0]).toContain('Main gate'); expect(rows[0][0]).toContain('Not seen since the server started 60 min ago'); expect(rows.map(row => row[1])).toEqual([true, false, true]); expect(rows[2][0]).toContain('Not seen for 20 minutes');
  });
  it('says what an empty public address and a short password mean', () => {
    mount({ ...state(), passwordIsShort: true }); expect(screen.getByText(/QR codes are hidden/)).toBeTruthy(); expect(screen.getByText(/admin password is short/)).toBeTruthy();
  });
});
