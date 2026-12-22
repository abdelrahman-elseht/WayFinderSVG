// Owns: what the CMS gets about the venue (first page load and every save): draft, published, closures, revisions, and when each screen was last seen. Server only.
import { adminPasswordIsShort } from './admin-auth';
import { screensSeen } from './screen-presence';
import { closuresRevision, hasUnpublishedChanges, readVenueState, venueRevision } from './venue-store';
import type { VenueState } from './venue';

export type VenueAdminState = Omit<VenueState, 'schemaVersion'> & {
  revision: string; closuresRevision: string; unpublished: boolean;
  /** Server clock, so "15 minutes ago" does not depend on the staff computer. */
  passwordIsShort: boolean;
  now: number; listeningSince: number; screens: { id: string; lastSeen: number }[];
};
export async function venueAdminState(state?: VenueState): Promise<VenueAdminState> {
  const current = state ?? await readVenueState(); const { since, screens } = screensSeen();
  return { draft: current.draft, published: current.published, closures: current.closures, revision: venueRevision(current), closuresRevision: closuresRevision(current), unpublished: hasUnpublishedChanges(current), passwordIsShort: adminPasswordIsShort(), now: Date.now(), listeningSince: since, screens };
}
