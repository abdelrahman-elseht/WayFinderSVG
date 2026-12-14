// Owns: the admin API for the building-level kiosk settings (caption and voice switches, low reach strip height): read, save draft, publish.
// Same-origin, admin-authorised and revision-checked like api/admin/content. Store rules: lib/kiosk-settings-store.ts.
import { adminAuthorized, adminDenied } from '../../../../lib/admin-auth';
import { readSettingsState, settingsRevision, StaleSettingsRevisionError, validateKioskSettings, writeSettingsState } from '../../../../lib/kiosk-settings-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });

function sameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  const hosts = [request.headers.get('host'), request.headers.get('x-forwarded-host')]
    .flatMap(value => value?.split(',').map(part => part.trim()) || []).filter(Boolean);
  try {
    const parsed = new URL(origin || '');
    return parsed.origin === origin && hosts.includes(parsed.host);
  } catch {
    return false;
  }
}

export async function GET(request: Request) {
  if (!adminAuthorized(request.headers)) return adminDenied();
  try {
    const state = await readSettingsState();
    return json({ ...state, revision: settingsRevision(state) });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : String(error) }, 503);
  }
}

export async function POST(request: Request) {
  if (!adminAuthorized(request.headers)) return adminDenied();
  if (!sameOrigin(request) || request.headers.get('x-cms-editor') !== '1') return json({ error: 'Same-origin CMS requests only' }, 403);
  if (!request.headers.get('content-type')?.startsWith('application/json')) return json({ error: 'JSON required' }, 415);
  try {
    const text = await request.text();
    if (text.length > 30_000) return json({ error: 'Settings body too large' }, 413);
    const body = JSON.parse(text) as { action?: string; settings?: unknown; revision?: string };
    if (typeof body.revision !== 'string' || !/^[a-f0-9]{64}$/.test(body.revision)) return json({ error: 'A valid settings revision is required' }, 400);
    const settings = validateKioskSettings(body.settings);
    if (body.action !== 'save' && body.action !== 'publish') return json({ error: 'action must be save or publish' }, 400);
    const state = await readSettingsState();
    const next = body.action === 'save' ? { draft: settings, published: state.published } : { draft: settings, published: settings };
    const revision = await writeSettingsState(next, body.revision);
    return json({ ok: true, status: body.action === 'save' ? 'draft' : 'published', ...next, revision });
  } catch (error) {
    if (error instanceof StaleSettingsRevisionError) return json({ error: error.message }, 409);
    return json({ error: error instanceof Error ? error.message : String(error) }, 422);
  }
}
