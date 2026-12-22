// @vitest-environment jsdom
// When the page counts a visit and a started route (components/UsageTracking.tsx).
import React from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PHONE_SESSION_KEY, PHONE_SESSION_MS, UsageTracking } from '../../apps/web/components/UsageTracking';
import { resetTracking, SEND_AFTER_MS } from '../../apps/web/lib/track';

const role = vi.hoisted(() => ({ kind: 'screen' as 'screen' | 'visitor' }));
vi.mock('../../apps/web/components/venue/VenueProvider', () => ({ usePageRole: () => role }));

let sent: { type: string; item: string; source: string }[] = [];
const flush = () => { vi.advanceTimersByTime(SEND_AFTER_MS); return sent.map(event => `${event.type}:${event.item}:${event.source}`); };
beforeEach(() => {
  vi.useFakeTimers(); sent = []; role.kind = 'screen'; window.localStorage.clear(); resetTracking();
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => { sent.push(...JSON.parse(init.body as string).events); return new Response(null, { status: 204 }); }));
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); resetTracking(); });

const view = (marker: string, destinationId: string | null = null, ready = false) => <UsageTracking resetMarker={marker} startedRoute={{ destinationId, ready }} />;

describe('UsageTracking', () => {
  it('counts one visit per reset of a screen, on the first input', () => {
    const page = render(view('0'));
    expect(flush()).toEqual([]);
    fireEvent.pointerDown(window); fireEvent.pointerDown(window); fireEvent.keyDown(window);
    expect(flush()).toEqual(['session::screen']);
    page.rerender(view('1')); fireEvent.keyDown(window);
    expect(flush()).toHaveLength(2);
  });
  it('counts a phone once in two hours', () => {
    role.kind = 'visitor';
    render(view('0')); expect(flush()).toEqual(['session::phone']); cleanup();
    render(view('0')); expect(flush()).toHaveLength(1); cleanup();
    window.localStorage.setItem(PHONE_SESSION_KEY, String(Date.now() - PHONE_SESSION_MS - 1));
    render(view('0')); expect(flush()).toHaveLength(2);
  });
  it('counts a route once when it is on the map, not on replay or a change of start', () => {
    role.kind = 'screen';
    const page = render(view('0'));
    page.rerender(view('0', 'room-a', false)); expect(flush()).toEqual([]);
    page.rerender(view('0', 'room-a', true)); page.rerender(view('0', 'room-a', false)); page.rerender(view('0', 'room-a', true));
    expect(flush()).toEqual(['route-start:room-a:screen']);
    page.rerender(view('0')); page.rerender(view('0', 'room-a', true));
    expect(flush()).toHaveLength(2);
  });
  it('counts the code that opened a page once, and a handed-over route not a second time', () => {
    role.kind = 'visitor'; window.localStorage.setItem(PHONE_SESSION_KEY, String(Date.now()));
    const opened = (type: 'qr-scan' | 'handoff', item: string, destinationId: string | null) => <UsageTracking resetMarker="0" startedRoute={{ destinationId, ready: !!destinationId }} scanned={scans[`${type}:${item}`] ??= { type, item }} />;
    const scans: Record<string, { type: 'qr-scan' | 'handoff'; item: string }> = {};
    const page = render(opened('handoff', 'room-a', 'room-a')); page.rerender(opened('handoff', 'room-a', 'room-a')); expect(flush()).toEqual(['handoff:room-a:phone']);
    page.rerender(opened('handoff', 'room-a', 'room-b')); expect(flush()).toEqual(['handoff:room-a:phone', 'route-start:room-b:phone']); cleanup(); sent = [];
    render(opened('qr-scan', 'point:abc', null)); expect(flush()).toEqual(['qr-scan:abc:phone']);
  });
});
