// Owns: the admin API of closures (T801). They take effect at once and are not part of the draft, so no revision is asked for.
// POST { action: 'close', closure } | { action: 'change', id, expectedEnd?, reason? } | { action: 'reopen', id } -> VenueAdminState, or { error, problems } (422), or 409 when it was already reopened.
import { adminJson, readCmsJson } from '../../../../../lib/admin-request';
import { venueAdminState } from '../../../../../lib/venue-admin';
import { changeClosure, ClosureGoneError, closePlace, reopenPlace } from '../../../../../lib/venue-closures';
import { VenueProblemsError } from '../../../../../lib/venue-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const input = await readCmsJson(request, 20_000);
  if ('response' in input) return input.response;
  const { action, closure, id, expectedEnd, reason } = input.body;
  try {
    if (action === 'close' && closure && typeof closure === 'object') return adminJson(await venueAdminState(await closePlace(closure as Record<string, unknown>)));
    if (action === 'change') return adminJson(await venueAdminState(await changeClosure(id, { expectedEnd, reason })));
    if (action === 'reopen') return adminJson(await venueAdminState(await reopenPlace(id)));
    return adminJson({ error: 'action must be close, change or reopen' }, 400);
  } catch (error) {
    if (error instanceof ClosureGoneError) return adminJson({ error: error.message }, 409);
    if (error instanceof VenueProblemsError) return adminJson({ error: error.message, problems: error.problems }, 422);
    return adminJson({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
}
