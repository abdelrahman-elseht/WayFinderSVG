// Owns: what every preview address shares: the admin sign-in check (proxy.ts covers /api/admin too; this is the second lock) and answers that are never stored.
import { adminBusy, adminDenied, adminSignIn } from './admin-auth';

export const PREVIEW_HEADERS = { 'Cache-Control': 'no-store' };
export async function previewRefusal(request: Request): Promise<Response | null> {
  const signIn = await adminSignIn(request.headers);
  return signIn === 'ok' ? null : signIn === 'busy' ? adminBusy() : adminDenied();
}
export function previewFailure(error: unknown) {
  console.error(`CMS preview failed: ${error}`);
  return Response.json({ error: 'The draft could not be loaded.' }, { status: 422, headers: PREVIEW_HEADERS });
}
