// @vitest-environment jsdom
// Ownership: how a screen picks up what was published (components/venue/VenueProvider.tsx), T005: every 5 minutes, only when nobody is using it, and nothing on a visitor's page.
import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePageRole, useVenue, VenueProvider } from '../../apps/web/components/venue/VenueProvider';
import { EMPTY_PUBLIC_VENUE, type VenueResponse } from '../../apps/web/lib/venue';

const refresh = vi.fn(); const router = { refresh };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const MINUTE = 60_000;
const base: VenueResponse = { revision: 'r1', build: 'b1', floors: { GF: 'g', '01': 'f', '02': 's' }, kioskSettings: 'k', venue: EMPTY_PUBLIC_VENUE };
const newer: VenueResponse = { ...base, revision: 'r2', venue: { ...EMPTY_PUBLIC_VENUE, settings: { ...EMPTY_PUBLIC_VENUE.settings, idleSeconds: 55 } } };
let answer: () => Promise<Response>; let asked: string[];
function Probe({ inUse = false }: { inUse?: boolean }) {
  const { venue, setInUse } = useVenue(); const role = usePageRole();
  React.useEffect(() => setInUse(inUse), [inUse, setInUse]);
  return <p data-testid="probe">{role?.kind ?? 'unknown'} {venue.settings.idleSeconds}</p>;
}
const ui = (inUse = false, initial = base) => <VenueProvider initial={initial}><Probe inUse={inUse} /></VenueProvider>;
const text = () => screen.getByTestId('probe').textContent;
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
beforeEach(() => {
  vi.useFakeTimers(); refresh.mockClear(); asked = []; answer = async () => Response.json(newer);
  vi.stubGlobal('fetch', vi.fn((url: string) => { asked.push(url); return answer(); })); window.history.replaceState(null, '', '/?screen=entrance');
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('a screen', () => {
  it('asks soon after it starts and then every 5 minutes, by its own name', async () => {
    answer = async () => Response.json(base); render(ui());
    await pass(5000); expect(asked).toEqual(['/api/venue?screen=entrance']);
    await pass(10 * MINUTE); expect(asked).toHaveLength(3); expect(text()).toBe('screen 20'); expect(refresh).not.toHaveBeenCalled();
  });
  it('takes a change of the venue file without reloading or refreshing', async () => {
    render(ui()); await pass(5000); expect(text()).toBe('screen 55'); expect(refresh).not.toHaveBeenCalled();
  });
  it('refreshes the server page when floors, room content or kiosk settings changed', async () => {
    answer = async () => Response.json({ ...base, floors: { ...base.floors, '01': 'new' } });
    const view = render(ui()); await pass(5000); expect(refresh).toHaveBeenCalledTimes(1);
    view.rerender(ui(false, { ...newer, floors: { ...base.floors, '01': 'new' } })); expect(text()).toBe('screen 55');
  });
  it('waits while someone uses it and for 20 s after the last touch', async () => {
    const view = render(ui(true)); await pass(2 * MINUTE); expect(text()).toBe('screen 20');
    view.rerender(ui(false)); act(() => { window.dispatchEvent(new Event('pointerdown')); });
    await pass(15_000); expect(text()).toBe('screen 20'); await pass(16_000); expect(text()).toBe('screen 55');
  });
  it('changes nothing when the network is down or the answer is broken, and recovers', async () => {
    answer = async () => { throw new TypeError('offline'); }; render(ui()); await pass(5000);
    answer = async () => new Response('<html>', { status: 502 }); await pass(5 * MINUTE); expect(text()).toBe('screen 20');
    answer = async () => Response.json(newer); await pass(5 * MINUTE); expect(text()).toBe('screen 55');
  });
});

describe('closures (T807)', () => {
  const closed: VenueResponse = { ...newer, venue: { ...newer.venue, closures: [{ id: 'c1', kind: 'lift', transitionId: 'lift-1', reason: { en: 'Maintenance', ar: 'صيانة' } }] } };
  const count = () => screen.getByTestId('closed').textContent;
  function Closed({ inUse = false }: { inUse?: boolean }) { return <><Probe inUse={inUse} /><Count /></>; }
  function Count() { return <p data-testid="closed">{useVenue().venue.closures.length}</p>; }
  const page = (inUse = false) => <VenueProvider initial={base}><Closed inUse={inUse} /></VenueProvider>;
  it('a phone in use hears of a closure within a minute and takes nothing else', async () => {
    window.history.replaceState(null, '', '/q/atm-one'); answer = async () => Response.json(closed); render(page(true));
    await pass(MINUTE); expect(count()).toBe('1'); expect(text()).toBe('visitor 20'); expect(refresh).not.toHaveBeenCalled();
  });
  it('the first touch after a pause asks, further touches do not', async () => {
    window.history.replaceState(null, '', '/q/atm-one'); answer = async () => Response.json(closed); render(page()); await pass(10 * MINUTE); expect(asked).toEqual([]); expect(count()).toBe('0');
    act(() => { window.dispatchEvent(new Event('pointerdown')); }); await pass(3000); expect(count()).toBe('1');
    act(() => { window.dispatchEvent(new Event('pointerdown')); }); await pass(3000); expect(asked).toHaveLength(1);
  });
  it('a page that comes back to the front asks', async () => {
    window.history.replaceState(null, '', '/q/atm-one'); answer = async () => Response.json(closed); render(page()); await pass(5 * MINUTE);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); }); await pass(1000); expect(count()).toBe('1');
  });
  it('a screen applies a closure while someone uses it, and the rest of the change only afterwards; reopening is as quick', async () => {
    answer = async () => Response.json(closed); const view = render(page(true)); await pass(5000); expect(count()).toBe('1'); expect(text()).toBe('screen 20');
    answer = async () => Response.json(newer); await pass(MINUTE); expect(count()).toBe('0'); expect(text()).toBe('screen 20');
    view.rerender(page(false)); await pass(MINUTE); expect(text()).toBe('screen 55');
  });
});

describe('a visitor page', () => {
  it('does not poll', async () => {
    window.history.replaceState(null, '', '/q/atm-one'); render(ui()); await pass(30 * MINUTE); expect(text()).toBe('visitor 20'); expect(asked).toEqual([]);
  });
});
