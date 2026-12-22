// Ownership: the usage counts (lib/analytics-*, /api/events, /api/admin/reports, lib/track.ts, scripts/demo). Throwaway folders under the OS temp dir, never .data.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { GET as reportGet } from '../../apps/web/app/api/admin/reports/route';
import { POST } from '../../apps/web/app/api/events/route';
import { buildReport, reportCsv, type UsageReport } from '../../apps/web/lib/analytics-report';
import { flushAnalytics, MAX_PER_MINUTE, readMonth, recordEvents, resetAnalyticsBuffer } from '../../apps/web/lib/analytics-store';
import { CURATION_ROOM_IDS } from '../../apps/web/lib/low-reach-room-ids';
import { resetTracking, SEND_AFTER_MS, setTrackSource, track } from '../../apps/web/lib/track';

let directory = '';
const [ROOM_A, ROOM_B] = CURATION_ROOM_IDS.GF;
beforeEach(async () => {
  directory = await mkdtemp(path.join(os.tmpdir(), 'wayfinding-analytics-'));
  vi.stubEnv('WAYFINDING_ANALYTICS_STORE', path.join(directory, 'counts')); vi.stubEnv('WAYFINDING_VENUE_STORE', path.join(directory, 'venue.json'));
  vi.stubEnv('WAYFINDING_ADMIN_USER', 'test-admin'); vi.stubEnv('WAYFINDING_ADMIN_PASSWORD', 'test-password');
  resetAnalyticsBuffer();
});
afterEach(async () => { resetAnalyticsBuffer(); vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); await rm(directory, { recursive: true, force: true }); });

const post = (body: unknown, type = 'application/json') => POST(new Request('http://localhost/api/events', { method: 'POST', headers: { 'Content-Type': type }, body: typeof body === 'string' ? body : JSON.stringify(body) }));
const admin = (query = '') => new Request(`http://localhost/api/admin/reports${query}`, { headers: { authorization: `Basic ${Buffer.from('test-admin:test-password').toString('base64')}` } });
const report = async (query = '?days=7') => await (await reportGet(admin(query))).json() as UsageReport;
const event = (type: string, item = '', source = 'screen') => ({ type, item, source });
const at = (iso: string) => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(iso)); };

describe('a scripted day', () => {
  it('gives exactly its totals, in the venue time zone', async () => {
    at('2026-12-20T07:15:00Z');
    await post({ events: [event('session'), event('place-from-search', ROOM_A), event('route-start', ROOM_A)] });
    await post({ events: [event('session', '', 'phone'), event('route-start', ROOM_A, 'phone'), event('route-start', ROOM_B)] });
    vi.setSystemTime(new Date('2026-12-20T13:40:00Z'));
    await post({ events: [event('session'), event('facility', 'prayer')] });
    vi.setSystemTime(new Date('2026-12-21T09:00:00Z'));
    const result = await report();
    expect(result.totals).toEqual({ 'place-from-search': 1, 'route-start': 3, 'qr-scan': 0, handoff: 0, facility: 1, session: 3 });
    expect(result.visited.map(row => [row.id, row.screen, row.phone, row.total])).toEqual([[ROOM_A, 1, 1, 2], [ROOM_B, 1, 0, 1]]);
    expect(result.searched.map(row => [row.id, row.total])).toEqual([[ROOM_A, 1]]);
    // 2026-12-20 is a Sunday; Cairo is UTC+2 in December.
    expect(result.hours[0][9]).toBe(2); expect(result.hours[0][15]).toBe(1); expect(result.hours.flat().reduce((a, b) => a + b)).toBe(3);
    expect(result.demo).toBe(false);
  });
  it('survives a restart and stores nothing but hours, types, ids and sources', async () => {
    at('2026-12-20T07:15:00Z');
    await post({ events: [event('route-start', ROOM_A)], visitor: 'someone' });
    flushAnalytics(); resetAnalyticsBuffer();
    const saved = JSON.parse(await readFile(path.join(directory, 'counts', '2026-12.json'), 'utf8'));
    expect(saved).toEqual({ schemaVersion: 1, hours: { '2026-12-20T07': { [`route-start|${ROOM_A}|screen`]: 1 } }, dropped: 0 });
    await post({ events: [event('route-start', ROOM_A)] }); flushAnalytics();
    expect(readMonth('2026-12').hours['2026-12-20T07']).toEqual({ [`route-start|${ROOM_A}|screen`]: 2 });
  });
});

describe('time zones', () => {
  const file = (utcHour: string) => ({ schemaVersion: 1 as const, dropped: 0, hours: { [utcHour]: { 'session||screen': 1 } } });
  const hourOf = (utcHour: string, timeZone: string) => {
    const { counts } = buildReport([file(utcHour)], { days: 90, now: new Date('2026-12-01T00:00:00Z'), timeZone, names: new Map() });
    return counts.map(row => [row.date, row.hour]);
  };
  it('follows daylight saving of the zone', () => {
    expect(hourOf('2026-10-29T06', 'Africa/Cairo')).toEqual([['2026-10-29', 9]]); // summer time, UTC+3
    expect(hourOf('2026-11-02T06', 'Africa/Cairo')).toEqual([['2026-11-02', 8]]); // UTC+2
  });
  it('reads old counts in a corrected zone', () => {
    expect(hourOf('2026-11-02T22', 'UTC')).toEqual([['2026-11-02', 22]]);
    expect(hourOf('2026-11-02T22', 'Asia/Dubai')).toEqual([['2026-11-03', 2]]);
  });
  it('keeps a range to whole local days', () => {
    const now = new Date('2026-12-08T10:00:00Z');
    const { report: week } = buildReport([file('2026-12-01T21'), file('2026-12-01T22')], { days: 7, now, timeZone: 'Africa/Cairo', names: new Map() });
    expect([week.from, week.to, week.totals.session]).toEqual(['2026-12-02', '2026-12-08', 1]);
  });
});

describe('the public endpoint', () => {
  it('counts only known types and ids, and says how many it refused', async () => {
    await post({ events: [event('route-start', 'no-such-room'), event('typed', ROOM_A), event('session', 'x'), event('qr-scan', ROOM_A), event('session', '', 'bot'), { type: 'session' }, event('session')] });
    const result = await report();
    expect(result.totals.session).toBe(1); expect(result.totals['route-start']).toBe(0); expect(result.dropped).toBe(6);
  });
  it('takes 20 events a batch and no more than the limit a minute', async () => {
    await post({ events: Array.from({ length: 30 }, () => event('session')) });
    expect((await report()).totals.session).toBe(20); expect((await report()).dropped).toBe(10);
    const now = new Date('2030-01-01T10:00:00Z');
    expect(recordEvents(Array.from({ length: MAX_PER_MINUTE + 5 }, () => ({ type: 'session', item: '', source: 'screen' }) as const), 0, now)).toEqual({ kept: MAX_PER_MINUTE, dropped: 5 });
  });
  it('refuses other content types and large or broken bodies', async () => {
    expect((await post({ events: [] }, 'text/plain')).status).toBe(415);
    expect((await post('x'.repeat(5000))).status).toBe(413);
    expect((await post('{')).status).toBe(400);
  });
  it('can be switched off', async () => {
    vi.stubEnv('WAYFINDING_ANALYTICS', 'off');
    expect((await post({ events: [event('session')] })).status).toBe(204);
    expect((await report()).totals.session).toBe(0); expect((await report()).enabled).toBe(false);
  });
});

describe('a failed write', () => {
  it('keeps the counts and writes them later', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const blocker = path.join(directory, 'blocker'); await writeFile(blocker, '');
    vi.stubEnv('WAYFINDING_ANALYTICS_STORE', path.join(blocker, 'counts'));
    at('2026-12-20T07:00:00Z'); recordEvents([{ type: 'session', item: '', source: 'screen' }]); flushAnalytics();
    vi.stubEnv('WAYFINDING_ANALYTICS_STORE', path.join(directory, 'counts')); flushAnalytics(); resetAnalyticsBuffer();
    expect(readMonth('2026-12').hours['2026-12-20T07']).toEqual({ 'session||screen': 1 });
  });
  it('sets a damaged month file aside instead of writing over it', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    at('2026-12-20T07:00:00Z'); recordEvents([{ type: 'session', item: '', source: 'screen' }]); flushAnalytics();
    await writeFile(path.join(directory, 'counts', '2026-12.json'), 'not json');
    recordEvents([{ type: 'session', item: '', source: 'phone' }]); flushAnalytics();
    expect(readMonth('2026-12').hours['2026-12-20T07']).toEqual({ 'session||phone': 1 });
    expect((await readdir(path.join(directory, 'counts'))).some(name => name.includes('damaged'))).toBe(true);
  });
});

describe('reports for staff', () => {
  it('needs a sign-in and a known range', async () => {
    expect((await reportGet(new Request('http://localhost/api/admin/reports'))).status).toBe(401);
    expect((await reportGet(admin('?days=8'))).status).toBe(400);
  });
  it('downloads a CSV with names that a spreadsheet will not run', async () => {
    await post({ events: [event('route-start', ROOM_A)] });
    const answer = await reportGet(admin('?days=7&format=csv'));
    expect(answer.headers.get('content-disposition')).toContain('.csv');
    expect(await answer.text()).toContain(`route-start,${ROOM_A},`);
    expect(reportCsv([{ date: 'd', hour: 1, type: 'route-start', id: 'i', name: { en: '=1+1', ar: 'a,b' }, source: 'screen', count: 1 }], false)).toContain(`,'=1+1,"a,b",`);
  });
});

describe('the page', () => {
  it('sends one small batch after a moment, and nothing before it knows what it is', async () => {
    vi.useFakeTimers();
    const fetched = vi.fn(async (_url: string, _init: RequestInit) => new Response(null, { status: 204 })); vi.stubGlobal('fetch', fetched);
    resetTracking(); track('session'); setTrackSource('screen'); track('session'); track('route-start', ROOM_A);
    expect(fetched).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(SEND_AFTER_MS);
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetched.mock.calls[0][1].body as string)).toEqual({ events: [event('session'), event('route-start', ROOM_A)] });
    resetTracking();
  });
});

describe('the DEMO script', () => {
  const script = path.resolve('scripts/demo/analytics-demo.mjs');
  it('writes marked made-up counts, and only where asked', async () => {
    const target = path.join(directory, 'counts');
    execFileSync(process.execPath, [script, target], { env: { ...process.env, WAYFINDING_ANALYTICS_STORE: '' } });
    const result = await report('?days=30');
    expect(result.demo).toBe(true); expect(result.totals.session).toBeGreaterThan(100); expect(result.visited.length).toBeGreaterThan(10);
  });
  it('refuses a folder with real counts', async () => {
    recordEvents([{ type: 'session', item: '', source: 'screen' }]); flushAnalytics();
    const before = await readdir(path.join(directory, 'counts'));
    const run = spawnSync(process.execPath, [script, path.join(directory, 'counts')], { env: { ...process.env, WAYFINDING_ANALYTICS_STORE: '' } });
    expect(run.status).toBe(1); expect(await readdir(path.join(directory, 'counts'))).toEqual(before);
  });
});
