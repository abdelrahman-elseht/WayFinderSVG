// Owns: the draft venue for the CMS preview (D169). GET: what GET /api/venue answers, from the drafts. POST { graphs }: everything the preview draws, with map paths
// that are not saved yet. Admin only, never stored. Nothing is written.
import { previewData, previewPayload, type PreviewGraphs } from '../../../../lib/preview-data';
import { PREVIEW_HEADERS, previewFailure, previewRefusal } from '../../../../lib/preview-route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const refused = await previewRefusal(request);
  if (refused) return refused;
  try { return Response.json((await previewData()).venue, { headers: PREVIEW_HEADERS }); } catch (error) { return previewFailure(error); }
}

export async function POST(request: Request) {
  const refused = await previewRefusal(request);
  if (refused) return refused;
  if (request.headers.get('x-cms-editor') !== '1') return Response.json({ error: 'Missing editor header' }, { status: 403, headers: PREVIEW_HEADERS });
  try {
    const { graphs } = await request.json() as { graphs?: PreviewGraphs };
    return Response.json(previewPayload(await previewData(graphs)), { headers: PREVIEW_HEADERS });
  } catch (error) { return previewFailure(error); }
}
