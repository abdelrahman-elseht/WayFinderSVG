// Ownership: slowing down wrong sign-ins and the password length rule (lib/admin-auth.ts, proxy.ts), T007.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { adminAuthorized, adminPasswordIsShort, adminSignIn, FREE_WRONG_ATTEMPTS, MAX_WAIT_MS, MAX_WAITING, resetSignInAttempts, WRONG_ATTEMPT_WINDOW_MS, waitAfter } from '../../apps/web/lib/admin-auth';
import { proxy } from '../../apps/web/proxy';

const basic = (password: string) => new Headers({ authorization: `Basic ${Buffer.from(`staff:${password}`).toString('base64')}` });
const configure = (password: string, open = '') => { vi.stubEnv('WAYFINDING_ADMIN_USER', 'staff'); vi.stubEnv('WAYFINDING_ADMIN_PASSWORD', password); vi.stubEnv('WAYFINDING_PUBLIC_SERVER', open); };
beforeEach(() => { vi.useFakeTimers(); resetSignInAttempts(); configure('right-password'); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); resetSignInAttempts(); });
/** How long the answer took, in fake milliseconds. */
async function timed(headers: Headers) {
  const start = Date.now(); let result: string | undefined; void adminSignIn(headers).then(value => { result = value; });
  for (;;) { await vi.advanceTimersByTimeAsync(0); if (result) return { result, ms: Date.now() - start }; await vi.advanceTimersByTimeAsync(100); }
}

describe('sign-in protection', () => {
  it('answers a few typing mistakes at once, then waits longer each time, up to the limit', async () => {
    const waits: number[] = []; for (let index = 0; index < 13; index++) waits.push((await timed(basic('wrong'))).ms);
    expect(waits.slice(0, FREE_WRONG_ATTEMPTS)).toEqual([0, 0, 0, 0, 0]); expect(waits.slice(5, 10)).toEqual([500, 1000, 2000, 4000, 8000]); expect(waits.slice(10)).toEqual([MAX_WAIT_MS, MAX_WAIT_MS, MAX_WAIT_MS]);
    expect(waitAfter(1000)).toBe(MAX_WAIT_MS);
  });
  it('never locks the account: the right password works at once, and does not clear the count', async () => {
    for (let index = 0; index < 7; index++) await timed(basic('wrong'));
    expect(await timed(basic('right-password'))).toEqual({ result: 'ok', ms: 0 }); expect((await timed(basic('wrong'))).ms).toBe(2000);
    await vi.advanceTimersByTimeAsync(WRONG_ATTEMPT_WINDOW_MS); expect((await timed(basic('wrong'))).ms).toBe(0);
  });
  it('looks at no password while many wrong ones wait, so guessing in parallel gains nothing', async () => {
    for (let index = 0; index < 12; index++) await timed(basic('wrong'));
    const waiting = Array.from({ length: MAX_WAITING }, () => adminSignIn(basic('wrong')));
    expect(await adminSignIn(basic('right-password'))).toBe('busy');
    await vi.advanceTimersByTimeAsync(MAX_WAIT_MS); await Promise.all(waiting); expect(await adminSignIn(basic('right-password'))).toBe('ok');
  });
  it('does not count the browser\'s first request, which has no password', async () => {
    for (let index = 0; index < 20; index++) expect(await adminSignIn(new Headers())).toBe('denied');
    expect((await timed(basic('wrong'))).ms).toBe(0);
  });
  it('asks for 12 characters only on a public server', () => {
    configure('admin'); expect(adminAuthorized(basic('admin'))).toBe(true); expect(adminPasswordIsShort()).toBe(true);
    configure('admin', '1'); expect(adminAuthorized(basic('admin'))).toBe(false);
    configure('twelve-chars', '1'); expect(adminAuthorized(basic('twelve-chars'))).toBe(true); expect(adminPasswordIsShort()).toBe(false);
    configure('four'); expect(adminAuthorized(basic('four'))).toBe(false);
  });
  it('the proxy lets staff in, asks strangers to sign in, and answers 429 when busy', async () => {
    const ask = (headers?: Headers) => proxy(new NextRequest('http://localhost:3000/admin', { headers }));
    expect((await ask(basic('right-password'))).status).toBe(200); const denied = await ask(); expect(denied.status).toBe(401); expect(denied.headers.get('www-authenticate')).toContain('Basic');
    for (let index = 0; index < 12; index++) await timed(basic('wrong'));
    const waiting = Array.from({ length: MAX_WAITING }, () => adminSignIn(basic('wrong'))); expect((await ask(basic('right-password'))).status).toBe(429);
    await vi.advanceTimersByTimeAsync(MAX_WAIT_MS); await Promise.all(waiting);
  });
});
