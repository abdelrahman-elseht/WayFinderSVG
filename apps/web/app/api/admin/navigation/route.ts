import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { adminAuthorized, adminDenied } from '../../../../lib/admin-auth';
import { navigationStorePath } from '../../../../lib/navigation-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const root = existsSync(path.join(process.cwd(), 'scripts/semantic-map/admin_editor.py')) ? process.cwd() : path.resolve(process.cwd(), '../..');
let active = 0;

const workerScripts = {
  GF: 'admin_editor.py',
  '01': 'floor_01_admin_editor.py',
  '02': 'floor_01_admin_editor.py',
} as const;
type FloorId = keyof typeof workerScripts;
const allowedFloor = (value: unknown): value is FloorId =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(workerScripts, value);

async function worker(floorId: FloorId, payload: unknown) {
  if (active >= 2) throw new Error('Editor busy. Retry after the current validation completes.');
  active++;
  try {
    return await new Promise<unknown>((resolve, reject) => {
      const local = path.join(root, process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python');
      // Windows installs the real interpreter as `python.exe`; `python3` is
      // commonly only the Microsoft Store execution alias and cannot launch
      // the geometry worker. Keep the repository venv and explicit override
      // ahead of the platform default.
      const executable = process.env.PYTHON_EXECUTABLE
        || (existsSync(local) ? local : process.platform === 'win32' ? 'python.exe' : 'python3');
      const script = path.join(root, 'scripts/semantic-map', workerScripts[floorId]);
      if (!existsSync(script)) { reject(new Error(`Admin editor worker is unavailable for floor ${floorId}`)); return; }
      const child = spawn(executable, floorId === 'GF' ? [script] : [script, floorId], {
        cwd: root, shell: false, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'],
        env: { ...process.env, WAYFINDING_NAVIGATION_STORE: navigationStorePath('GF') },
      });
      let output = '', error = '';
      const timer = setTimeout(() => { child.kill(); reject(new Error('Reconstruction timed out; check recovery journal before retrying a save.')); }, 240_000);
      child.stdout.on('data', data => { output += data; if (output.length > 32_000_000) child.kill(); });
      child.stderr.on('data', data => { error = (error + data).slice(-4000); });
      child.on('error', err => { clearTimeout(timer); reject(err); });
      child.stdin.on('error', () => { /* Exit/error handler provides the diagnostic. */ });
      child.on('close', code => {
        clearTimeout(timer);
        try {
          // Geometry workers may write progress diagnostics before their final
          // JSON response. Read the last parseable JSON line so those logs do
          // not corrupt the worker protocol.
          const lines = output.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
          let result: Record<string, unknown> | undefined;
          for (let index = lines.length - 1; index >= 0 && !result; index--) {
            try {
              const parsed: unknown = JSON.parse(lines[index]);
              if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) result = parsed as Record<string, unknown>;
            } catch { /* Continue past worker diagnostics. */ }
          }
          if (!result) throw new SyntaxError('Worker did not return JSON');
          if (code || result.error) reject(new Error(String(result.error || 'Worker failed'))); else resolve(result);
        }
        catch (err) { reject(err instanceof SyntaxError ? new Error(`Geometry worker failed: ${error}`) : err); }
      });
      child.stdin.end(JSON.stringify(payload));
    });
  } finally { active--; }
}
const json = (value: unknown, status = 200) => Response.json(value, { status, headers: { 'Cache-Control': 'no-store' } });

export async function GET(request: Request) {
  if (!adminAuthorized(request.headers)) return adminDenied();
  const floorId = new URL(request.url).searchParams.get('floorId');
  if (!allowedFloor(floorId)) return json({ error: 'Unsupported floorId' }, 400);
  try { return json(await worker(floorId, { action: 'load', floorId })); }
  catch (error) { return json({ error: String(error) }, 503); }
}

export async function POST(request: Request) {
  if (!adminAuthorized(request.headers)) return adminDenied();
  const origin = request.headers.get('origin');
  const hosts = [request.headers.get('host'), request.headers.get('x-forwarded-host')]
    .flatMap(value => value?.split(',').map(part => part.trim()) || [])
    .filter(Boolean);
  const protocols = [new URL(request.url).protocol.slice(0, -1), request.headers.get('x-forwarded-proto')]
    .flatMap(value => value?.split(',').map(part => part.trim()) || [])
    .filter(Boolean);
  let sameOrigin = false;
  try {
    const parsed = new URL(origin || '');
    sameOrigin = parsed.origin === origin && hosts.includes(parsed.host) && protocols.includes(parsed.protocol.slice(0, -1));
  } catch { /* Missing or malformed Origin fails closed. */ }
  if (!sameOrigin || request.headers.get('x-navigation-editor') !== '1') return json({ error: 'Same-origin editor requests only' }, 403);
  if (!request.headers.get('content-type')?.startsWith('application/json')) return json({ error: 'JSON required' }, 415);
  const reader = request.body?.getReader();
  if (!reader) return json({ error: 'Body required' }, 400);
  let size = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 300_000) { await reader.cancel(); return json({ error: 'Draft exceeds 300 KB' }, 413); }
    chunks.push(value);
  }
  let body: string;
  try { body = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)); }
  catch { return json({ error: 'Request body must be valid UTF-8' }, 400); }
  try {
    const payload: unknown = JSON.parse(body);
    if (!payload || typeof payload !== 'object' || Array.isArray(payload) || !allowedFloor((payload as Record<string, unknown>).floorId))
      return json({ error: 'Unsupported floorId' }, 400);
    const floorId = (payload as Record<string, unknown>).floorId as FloorId;
    return json(await worker(floorId, payload));
  }
  catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return json({ error: message }, /revision changed|Source changed|Source revision/i.test(message) ? 409 : 422);
  }
}
