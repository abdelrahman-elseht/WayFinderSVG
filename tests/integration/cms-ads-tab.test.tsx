// @vitest-environment jsdom
// Ownership: the CMS "Ads" page (components/admin/venue/tabs/AdsTab.tsx): groups, choosing one, ordering by the keyboard (also right to left), stop, seconds, delete, where ads show. Names are samples.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { OneLanguage } from '../../apps/web/components/admin/studio/language';
import { adsTab } from '../../apps/web/components/admin/venue/tabs/AdsTab';
import { useVenueCms, VenueCmsProvider } from '../../apps/web/components/admin/venue/venue-cms';
import { CURATION_ROOMS } from '../../apps/web/lib/low-reach-room-ids';
import { emptyVenue, type VenueAd, type VenueData } from '../../apps/web/lib/venue';
import type { VenueAdminState } from '../../apps/web/lib/venue-admin';

vi.mock('../../apps/web/components/admin/venue/upload-media', () => ({ uploadMedia: vi.fn(), videoSeconds: vi.fn() }));
afterEach(cleanup);
let draft: VenueData;
function Probe() { draft = useVenueCms().draft; return null; }
const ad = (id: string, active = true): VenueAd => ({ id, name: `SAMPLE ${id}`, kind: 'image', url: `/api/media/${'a'.repeat(64)}.webp`, poster: null, durationSeconds: 8, active });
function mount(language: 'en' | 'ar' = 'en') {
  const now = Date.parse('2026-12-15T10:00:00Z'); const Panel = adsTab.Panel;
  const initial = { draft: { ...emptyVenue(), ads: [ad('one'), ad('off', false), ad('two')] }, published: emptyVenue(), closures: [], revision: 'a'.repeat(64), closuresRevision: 'c', screens: [], now, listeningSince: now } as unknown as VenueAdminState;
  render(<VenueCmsProvider initial={initial} rooms={CURATION_ROOMS}><OneLanguage value={language}><Panel /></OneLanguage><Probe /></VenueCmsProvider>);
}
const rows = (group: string) => within(screen.getByTestId(`ads-${group}`)).queryAllByTestId(/^ad-row-/).map(node => node.dataset.testid!.slice(7));
const ids = () => draft.ads.map(item => item.id);

describe('Ads page', () => {
  it('groups what plays and what does not, and orders with the arrow keys inside a group', () => {
    mount(); expect([rows('playing'), rows('stopped')]).toEqual([['one', 'two'], ['off']]);
    fireEvent.keyDown(screen.getByTestId('ad-handle-two'), { key: 'ArrowUp' }); expect(rows('playing')).toEqual(['two', 'one']); expect(ids()).toEqual(['two', 'one', 'off']);
    expect(screen.getByTestId('ads-moved').textContent).toBe('SAMPLE two moved to position 1 of 2.');
  });
  it('follows the reading direction for left and right', () => {
    mount('ar'); fireEvent.keyDown(screen.getByTestId('ad-handle-one'), { key: 'ArrowLeft' }); expect(rows('playing')).toEqual(['two', 'one']);
  });
  it('changes one ad after pressing it: seconds, stop, delete after a second press', () => {
    mount(); fireEvent.click(screen.getByTestId('ad-row-one'));
    fireEvent.change(screen.getByTestId('ad-seconds'), { target: { value: '0' } }); expect(draft.ads[0].durationSeconds).toBe(8); expect(screen.getByRole('alert').textContent).toContain('Whole number');
    fireEvent.change(screen.getByTestId('ad-seconds'), { target: { value: '12' } }); expect(draft.ads[0].durationSeconds).toBe(12);
    fireEvent.click(screen.getByTestId('ad-toggle')); expect(rows('stopped')).toEqual(['one', 'off']);
    fireEvent.click(screen.getByTestId('ad-delete')); expect(ids()).toHaveLength(3); fireEvent.click(screen.getByTestId('ad-delete-confirm')); expect(ids()).toEqual(['off', 'two']);
  });
  it('keeps both switches for where ads show', () => {
    mount(); fireEvent.click(screen.getByTestId('ads-where'));
    const enabled = draft.settings.adsEnabled, phones = draft.settings.adsOnPhones;
    fireEvent.click(screen.getByTestId('ads-enabled')); fireEvent.click(screen.getByTestId('ads-phones'));
    expect([draft.settings.adsEnabled, draft.settings.adsOnPhones]).toEqual([!enabled, !phones]);
  });
});
