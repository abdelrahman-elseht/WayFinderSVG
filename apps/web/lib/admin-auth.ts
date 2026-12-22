// Owns: the sign-in of /admin, /cms and /api/admin: the one configured account, the password length rule, and slowing down wrong attempts. Server only. Decision D066.
// Does not own: which addresses are protected (proxy.ts for /admin and /api/admin, the page itself for /cms).
import { createHash, timingSafeEqual } from 'node:crypto';

export const PASSWORD_MIN = 5;
/** Asked for on a server that is open to the internet, recommended everywhere. */
export const PASSWORD_MIN_PUBLIC = 12;
const publicServer = () => /^(1|true|yes)$/i.test(process.env.WAYFINDING_PUBLIC_SERVER ?? '');
const requiredLength = () => publicServer() ? PASSWORD_MIN_PUBLIC : PASSWORD_MIN;
/** The CMS shows a warning; older installs with a short password keep working unless the server is marked public. */
export const adminPasswordIsShort = () => (process.env.WAYFINDING_ADMIN_PASSWORD ?? '').length < PASSWORD_MIN_PUBLIC;

/** Dedicated admin credentials until the project has an identity provider. Fail closed. */
export function adminAuthorized(headers: Headers): boolean {
  const username = process.env.WAYFINDING_ADMIN_USER;
  const password = process.env.WAYFINDING_ADMIN_PASSWORD;
  if (!username || !password || password.length < requiredLength()) return false;
  const header = headers.get('authorization');
  if (!header?.startsWith('Basic ')) return false;
  const supplied = Buffer.from(header.slice(6), 'base64').toString('utf8');
  const hash = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(hash(supplied), hash(`${username}:${password}`));
}

// Wrong attempts are counted for the whole server, not per address: an address is easy to fake, and a whole building can share one.
// A right password never clears the count (staff working in the CMS would reset it for an attacker all day); it only ages out.
export const FREE_WRONG_ATTEMPTS = 5;
export const WRONG_ATTEMPT_WINDOW_MS = 15 * 60_000;
export const MAX_WAIT_MS = 10_000;
/** While this many wrong attempts are waiting, nobody's password is looked at. Otherwise many at once would get round the wait. */
export const MAX_WAITING = 20;
type Attempts = { wrong: number[]; waiting: number };
// proxy.ts, pages and routes are bundled apart; the process object is what they share.
const shared = globalThis as unknown as { __wayfindingSignIn?: Attempts };
const attempts = (): Attempts => shared.__wayfindingSignIn ??= { wrong: [], waiting: 0 };
export const resetSignInAttempts = () => { delete shared.__wayfindingSignIn; };
export const waitAfter = (wrongAttempts: number) => wrongAttempts <= FREE_WRONG_ATTEMPTS ? 0 : Math.min(MAX_WAIT_MS, 500 * 2 ** (wrongAttempts - FREE_WRONG_ATTEMPTS - 1));

export type SignIn = 'ok' | 'denied' | 'busy';
/** Checks a sign-in and makes repeated wrong ones wait. The account is never locked. A request without a password (the browser's first one) is not an attempt. */
export async function adminSignIn(headers: Headers): Promise<SignIn> {
  if (!headers.get('authorization')) return 'denied';
  const state = attempts();
  if (state.waiting >= MAX_WAITING) return 'busy';
  if (adminAuthorized(headers)) return 'ok';
  const now = Date.now();
  state.wrong = state.wrong.filter(at => now - at < WRONG_ATTEMPT_WINDOW_MS).slice(-50); state.wrong.push(now);
  const wait = waitAfter(state.wrong.length);
  if (wait) {
    state.waiting += 1;
    try { await new Promise(resolve => setTimeout(resolve, wait)); } finally { state.waiting -= 1; }
  }
  return 'denied';
}

export function adminBusy() {
  return new Response('Too many wrong sign-ins at the moment. Try again in a few seconds.', { status: 429, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '10', 'Cache-Control': 'no-store' } });
}
export function adminDenied() {
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><title>Navigation editor authorization</title><body><main><h1>Administrator authorization required</h1><p>Configure WAYFINDING_ADMIN_USER and WAYFINDING_ADMIN_PASSWORD with a password of at least ${requiredLength()} characters, then restart the Next.js server.</p><p>Credentials are not configured on this server or were rejected.</p><p>See docs/navigation-editor-admin.md.</p></main></body></html>`, {
    status: 401, headers: { 'Content-Type': 'text/html; charset=utf-8', 'WWW-Authenticate': 'Basic realm="B03 Navigation Editor", charset="UTF-8"', 'Cache-Control': 'no-store' },
  });
}
