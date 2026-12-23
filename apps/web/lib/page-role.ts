// Owns: whether a page is a big screen or a visitor's own page (section 4.1 of specs/004-mall-kiosk-features, P2), and the address a screen returns to. Client safe, pure.
// A screen resets by itself, shows ads and shows the handoff code. A visitor page never does. The address decides, never the size of the window and never the server:
// one server serves both. The host name is read in the browser, because behind a proxy the server can see "localhost" for everyone.
import type { PublicVenue, VenuePoint } from './venue';
import { SCREEN_ID } from './venue/ids';

export type PageRole = { kind: 'screen'; /** null on localhost without `?screen=`. */ screenId: string | null } | { kind: 'visitor' };
export const VISITOR: PageRole = { kind: 'visitor' };
const LOCAL = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

export function screenIdFrom(value: string | string[] | null | undefined): string | null {
  return typeof value === 'string' && SCREEN_ID.test(value) ? value : null;
}
export function pageRole(address: { hostname: string; pathname: string; search: string }): PageRole {
  // The CMS preview (D169) is the screen or the visitor's phone, as the shape staff chose.
  if (address.pathname === '/cms/preview') return new URLSearchParams(address.search).get('shape') === 'phone' ? VISITOR : { kind: 'screen', screenId: null };
  // `/q/<point>` and `/r` are opened by a phone's camera, so they are visitor pages even on localhost.
  if (address.pathname !== '/') return VISITOR;
  const screenId = screenIdFrom(new URLSearchParams(address.search).get('screen'));
  return screenId || LOCAL.has(address.hostname) ? { kind: 'screen', screenId } : VISITOR;
}
/** The same address without the last visitor's floor. A refresh reads `?floor=`, so leaving it would bring that floor back. */
export function startAddress(address: { pathname: string; search: string }): string {
  const params = new URLSearchParams(address.search); params.delete('floor');
  const rest = params.toString();
  return rest ? `${address.pathname}?${rest}` : address.pathname;
}
/** The point where a screen stands, if staff have placed one. */
export function screenPoint(venue: PublicVenue, screenId: string | null): VenuePoint | null {
  return screenId ? venue.points.find(point => point.screenId === screenId) ?? null : null;
}
