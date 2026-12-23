// Owns: GET /api/admin/preview/navigation/<floor>: the body of GET /api/navigation/<floor> from the drafts, for the CMS preview (D169). Admin only, never stored.
import { isCmsFloorId } from '../../../../../../lib/content-store';
import { previewData } from '../../../../../../lib/preview-data';
import { PREVIEW_HEADERS, previewFailure, previewRefusal } from '../../../../../../lib/preview-route';
import { publicNavigationBundle, publicNavigationRevision } from '../../../../../../lib/public-navigation-bundle';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request, context: { params: Promise<{ floorId: string }> }) {
  const refused = await previewRefusal(request);
  if (refused) return refused;
  const { floorId } = await context.params;
  if (!isCmsFloorId(floorId)) return Response.json({ error: 'Unknown floor' }, { status: 404, headers: PREVIEW_HEADERS });
  try {
    const found = (await previewData()).floorBundles.find(bundle => bundle.floorData.floor.id === floorId)!;
    const bundle = publicNavigationBundle(found);
    const revision = publicNavigationRevision(bundle);
    const asked = new URL(request.url).searchParams.get('revision');
    return Response.json({ revision, bundle }, { status: asked !== null && asked !== revision ? 409 : 200, headers: PREVIEW_HEADERS });
  } catch (error) { return previewFailure(error); }
}
