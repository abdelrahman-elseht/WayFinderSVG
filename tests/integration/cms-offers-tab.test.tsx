// @vitest-environment jsdom
// Ownership: the CMS "Offers" tab (components/admin/venue/tabs/OffersTab.tsx) on the shared venue draft: add, dates, order, switch and its reasons, delete, preview, problems, and the switch in the Shops tab.
// The upload is mocked (its encoders need a browser). Names are samples.
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { offersTab } from '../../apps/web/components/admin/venue/tabs/OffersTab';
import { shopsTab } from '../../apps/web/components/admin/venue/tabs/ShopsTab';
import { useVenueCms, VenueActions, VenueCmsProvider } from '../../apps/web/components/admin/venue/venue-cms';
import { CURATION_ROOMS } from '../../apps/web/lib/low-reach-room-ids';
import { checkVenue, emptyVenue, type VenueData, type VenueOffer } from '../../apps/web/lib/venue';
import type { VenueAdminState } from '../../apps/web/lib/venue-admin';

const PICTURE = `/api/media/${'e'.repeat(64)}.webp`;
const uploadMedia = vi.hoisted(() => vi.fn());
vi.mock('../../apps/web/components/admin/venue/upload-media', () => ({ uploadMedia }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); uploadMedia.mockReset(); });

const LAB = 'B03-GF-G-43', CLINIC = 'B03-GF-G-28', S = 'B03-02-S-11';
let draft: VenueData;
function Probe() { draft = useVenueCms().draft; return null; }
/** Noon in Cairo on 15 December 2026, whatever the test machine's clock says. */
const now = Date.parse('2026-12-15T10:00:00Z');
function mount(start: Partial<VenueData> = {}, Panel = offersTab.Panel) {
  const initial = { draft: { ...emptyVenue(), ...start }, published: emptyVenue(), closures: [], revision: 'a'.repeat(64), closuresRevision: 'c', screens: [], now, listeningSince: now } as unknown as VenueAdminState;
  render(<VenueCmsProvider initial={initial} rooms={CURATION_ROOMS}><VenueActions /><Panel /><Probe /></VenueCmsProvider>);
}
const type = (id: string, value: string) => fireEvent.change(screen.getByTestId(id), { target: { value } });
const offer = (id: string, patch: Partial<VenueOffer> = {}): VenueOffer => ({ id, roomId: LAB, title: { en: `SAMPLE ${id}`, ar: '' }, details: { en: '', ar: '' }, image: null, firstDay: '2026-12-10', lastDay: '2026-12-20', ...patch });
const rows = (group: string) => within(screen.getByTestId(`offers-${group}`)).queryAllByTestId(/^offer-row-/).map(node => node.dataset.testid!.slice(10));
const open = (id: string) => fireEvent.click(screen.getByTestId(`offer-row-${id}`));

describe('Offers tab', () => {
  it('keeps an offer whose shop is gone in the list, with its warning', () => {
    mount({ offers: [offer('one', { roomId: 'B03-GF-G-999' })], roomTags: { 'B03-GF-G-999': { offers: true } } });
    expect(screen.getByTestId('offer-row-one').textContent).toContain('no longer exists'); open('one'); expect(screen.getByTestId('offer-why').textContent).toContain('no longer exists');
  });
  it('adds an offer for a shop from today, and says it stays hidden until the shop is allowed', () => {
    mount(); fireEvent.click(screen.getByTestId('offer-add')); type('offer-shop', S); const [made] = draft.offers; expect(made).toMatchObject({ roomId: S, firstDay: '2026-12-15', lastDay: '2026-12-21' });
    type('offer-title-en', 'SAMPLE Sale'); expect(screen.getByTestId('offer-why').textContent).toContain('may not show offers'); expect(rows('live')).toEqual([made.id]);
    fireEvent.click(screen.getByTestId('offers-allowed')); expect(draft.roomTags[S]).toEqual({ offers: true }); expect(screen.queryByTestId('offer-why')).toBeNull();
    expect(checkVenue(draft, { mode: 'published' }).problems).toEqual([]);
    const preview = screen.getByTestId('offer-preview'); expect(preview.textContent!.match(/SAMPLE Sale/g)).toHaveLength(1); expect(within(preview).queryByRole('button')).toBeNull();
  });
  it('sorts into now, coming and ended by the server\'s day, and moves within a group', () => {
    mount({ offers: [offer('one'), offer('next', { firstDay: '2026-12-16' }), offer('over', { lastDay: '2026-12-14' }), offer('two', { lastDay: '2026-12-15' })] });
    expect([rows('live'), rows('coming'), rows('ended')]).toEqual([['one', 'two'], ['next'], ['over']]);
    open('two'); fireEvent.click(screen.getByTestId('offer-row-order')); expect((screen.getByTestId('offer-down') as HTMLButtonElement).disabled).toBe(true); fireEvent.click(screen.getByTestId('offer-up')); expect(rows('live')).toEqual(['two', 'one']);
    expect((screen.getByTestId('offer-up') as HTMLButtonElement).disabled).toBe(true);
  });
  it('says why an offer does not show: shop coming soon, vacant, or a room the drawing marks unavailable', () => {
    const shop = (status: 'coming-soon' | 'vacant') => ({ roomId: LAB, floorId: 'GF' as const, name: { en: 'SAMPLE', ar: '' }, category: 'public' as const, logo: null, photo: null, description: { en: '', ar: '' }, status });
    const roomTags = { [LAB]: { offers: true }, [CLINIC]: { offers: true } };
    for (const [places, roomId, text] of [[[shop('coming-soon')], LAB, 'Coming soon'], [[shop('vacant')], LAB, 'vacant'], [[], CLINIC, 'unavailable']] as const) {
      mount({ offers: [offer('one', { roomId })], places: [...places], roomTags }); expect(screen.getByTestId('offer-row-one').textContent).toContain(text); cleanup();
    }
  });
  it('keeps a real day while a date is retyped, and never leaves the last day before the first', () => {
    mount({ offers: [offer('one')] }); open('one');
    type('offer-first-day', ''); expect(draft.offers[0].firstDay).toBe('2026-12-10');
    type('offer-first-day', '2026-12-25'); expect(draft.offers[0]).toMatchObject({ firstDay: '2026-12-25', lastDay: '2026-12-25' }); expect(rows('coming')).toEqual(['one']);
  });
  it('uploads a picture through the photo slot, removes it, and deletes after a second press', async () => {
    mount({ offers: [offer('one')] }); open('one'); const file = new File(['x'], 'a.png', { type: 'image/png' });
    uploadMedia.mockResolvedValueOnce({ url: PICTURE }); fireEvent.change(screen.getByTestId('offer-picture'), { target: { files: [file] } });
    await waitFor(() => expect(draft.offers[0].image).toBe(PICTURE)); expect(uploadMedia.mock.calls[0].slice(0, 2)).toEqual([file, 'image']);
    fireEvent.click(screen.getByRole('button', { name: /Remove the picture/ })); expect(draft.offers[0].image).toBeNull();
    fireEvent.click(screen.getByTestId('offer-delete')); expect(draft.offers).toHaveLength(1); fireEvent.click(screen.getByTestId('offer-delete-confirm')); expect(draft.offers).toEqual([]);
  });
  it('shows a publish problem on the offer and beside the field', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'Fix 1 problem', problems: [{ section: 'offers', id: 'one', field: 'title', message: 'title is needed' }] }, { status: 422 })));
    mount({ offers: [offer('one', { title: { en: '', ar: '' } })] }); open('one'); fireEvent.click(screen.getAllByTestId('venue-publish').at(-1)!);
    await screen.findByTestId('venue-problems'); expect(screen.getAllByRole('alert').map(node => node.textContent)).toContain('title is needed'); expect(screen.getByTestId('offer-row-one').dataset.problem).toBe('true');
  });
  it('has the same switch in the Shops tab; off keeps the offers and what the block is used for', () => {
    mount({ offers: [offer('one')], roomTags: { [LAB]: { facility: 'info', offers: true } } }, shopsTab.Panel); fireEvent.click(screen.getByTestId('shop-new')); fireEvent.click(screen.getByTestId(`shop-block-${LAB}`)); fireEvent.click(screen.getByTestId('shop-row-offers'));
    fireEvent.click(screen.getByTestId('offers-allowed')); expect(draft.roomTags).toEqual({ [LAB]: { facility: 'info' } }); expect(draft.offers).toHaveLength(1);
  });
});
