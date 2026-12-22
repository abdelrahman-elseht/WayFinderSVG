// Owns: the admin API of the venue file: read, save the draft, publish. Closures are changed by their own route (feature 7) through updateClosures().
// GET -> VenueAdminState. POST { action: 'save' | 'publish', draft: VenueData, revision } -> VenueAdminState, or { error, problems } (422), or 409 when someone else saved first.
import { adminAuthorized, adminDenied } from '../../../../lib/admin-auth';
import { adminJson, readCmsJson } from '../../../../lib/admin-request';
import { venueAdminState } from '../../../../lib/venue-admin';
import { publishVenue, saveVenueDraft, StaleVenueRevisionError, VenueProblemsError } from '../../../../lib/venue-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  if (!adminAuthorized(request.headers)) return adminDenied();
  try { return adminJson(await venueAdminState()); } catch (error) { return adminJson({ error: error instanceof Error ? error.message : String(error) }, 503); }
}

export async function POST(request: Request) {
  const input = await readCmsJson(request, 600_000);
  if ('response' in input) return input.response;
  const { action, draft, revision } = input.body;
  if (action !== 'save' && action !== 'publish') return adminJson({ error: 'action must be save or publish' }, 400);
  if (typeof revision !== 'string' || !/^[a-f0-9]{64}$/.test(revision)) return adminJson({ error: 'A valid revision is required' }, 400);
  try {
    return adminJson(await venueAdminState(await (action === 'save' ? saveVenueDraft : publishVenue)(draft, revision)));
  } catch (error) {
    if (error instanceof StaleVenueRevisionError) return adminJson({ error: error.message }, 409);
    if (error instanceof VenueProblemsError) return adminJson({ error: error.message, problems: error.problems }, 422);
    return adminJson({ error: error instanceof Error ? error.message : String(error) }, 500);
  }
}
