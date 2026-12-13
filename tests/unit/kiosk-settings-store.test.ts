// Ownership: the kiosk settings store and admin route (captions / voice switches). Uses a throwaway store under the OS temp dir (TEMP=E:\tmp\waysvg);
// it never touches .data/settings.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { GET, POST } from '../../apps/web/app/api/admin/settings/route';
import { DEFAULT_KIOSK_SETTINGS, publishedSettings, readSettingsState, settingsRevision, StaleSettingsRevisionError, validateKioskSettings, writeSettingsState } from '../../apps/web/lib/kiosk-settings-store';

let directory = '';
afterEach(async () => { vi.unstubAllEnvs(); if (directory) await rm(directory, { recursive: true, force: true }); directory = ''; });
async function useStore() {
  directory = await mkdtemp(path.join(os.tmpdir(), 'wayfinding-settings-'));
  const file = path.join(directory, 'kiosk.json');
  vi.stubEnv('WAYFINDING_SETTINGS_STORE', file);
  vi.stubEnv('WAYFINDING_ADMIN_USER', 'test-admin'); vi.stubEnv('WAYFINDING_ADMIN_PASSWORD', 'test-password');
  return file;
}
const request = (body: unknown, extra: Record<string, string> = {}) => new Request('http://localhost:3666/api/admin/settings', {
  method: 'POST', body: JSON.stringify(body),
  headers: { authorization: `Basic ${Buffer.from('test-admin:test-password').toString('base64')}`, origin: 'http://localhost:3666', host: 'localhost:3666', 'content-type': 'application/json', 'x-cms-editor': '1', ...extra },
});

describe('kiosk settings store', () => {
  it('defaults to captions and voice on, without creating a file', async () => {
    const file = await useStore();
    expect(await readSettingsState()).toEqual({ draft: DEFAULT_KIOSK_SETTINGS, published: DEFAULT_KIOSK_SETTINGS });
    expect(await publishedSettings()).toEqual({ captionsEnabled: true, voiceEnabled: true });
    await expect(readFile(file)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('saves a draft without changing what the kiosk reads, then publishes', async () => {
    await useStore();
    const first = await readSettingsState();
    const off = { captionsEnabled: false, voiceEnabled: false };
    const revision = await writeSettingsState({ draft: off, published: first.published }, settingsRevision(first));
    expect(await publishedSettings()).toEqual(DEFAULT_KIOSK_SETTINGS);
    expect((await readSettingsState()).draft).toEqual(off);
    await writeSettingsState({ draft: off, published: off }, revision);
    expect(await publishedSettings()).toEqual(off);
  });

  it('rejects a stale revision and keeps the file', async () => {
    const file = await useStore();
    const state = await readSettingsState();
    await writeSettingsState({ draft: { captionsEnabled: false, voiceEnabled: true }, published: state.published }, settingsRevision(state));
    const before = await readFile(file, 'utf8');
    await expect(writeSettingsState({ draft: state.draft, published: state.published }, settingsRevision(state))).rejects.toBeInstanceOf(StaleSettingsRevisionError);
    expect(await readFile(file, 'utf8')).toBe(before);
  });

  it('validates the shape: exactly two booleans', () => {
    for (const bad of [null, [], {}, { captionsEnabled: true }, { captionsEnabled: 'yes', voiceEnabled: true }, { captionsEnabled: true, voiceEnabled: true, extra: 1 }]) expect(() => validateKioskSettings(bad), JSON.stringify(bad)).toThrow();
    expect(validateKioskSettings({ captionsEnabled: false, voiceEnabled: true })).toEqual({ captionsEnabled: false, voiceEnabled: true });
  });

  it('falls back to the defaults for the kiosk when the file is corrupt, but the admin read fails loudly', async () => {
    const file = await useStore();
    await writeFile(file, '{not json');
    expect(await publishedSettings()).toEqual(DEFAULT_KIOSK_SETTINGS);
    await expect(readSettingsState()).rejects.toThrow();
  });
});

describe('admin settings route', () => {
  it('requires admin credentials, same origin and the editor header', async () => {
    await useStore();
    expect((await GET(new Request('http://localhost:3666/api/admin/settings'))).status).toBe(401);
    expect((await POST(request({}, { authorization: 'Basic eDp5' }))).status).toBe(401);
    expect((await POST(request({}, { origin: 'http://evil.example' }))).status).toBe(403);
    expect((await POST(request({}, { 'x-cms-editor': '0' }))).status).toBe(403);
  });

  it('saves and publishes through the revision, returns 409 for a stale one and 422 for bad settings', async () => {
    await useStore();
    const read = await GET(new Request('http://localhost:3666/api/admin/settings', { headers: { authorization: `Basic ${Buffer.from('test-admin:test-password').toString('base64')}` } }));
    const { revision } = await read.json();
    const off = { captionsEnabled: false, voiceEnabled: false };
    const saved = await POST(request({ action: 'save', settings: off, revision }));
    expect(saved.status).toBe(200);
    const savedBody = await saved.json();
    expect(savedBody.published).toEqual(DEFAULT_KIOSK_SETTINGS);
    expect((await POST(request({ action: 'publish', settings: off, revision }))).status).toBe(409);
    const published = await POST(request({ action: 'publish', settings: off, revision: savedBody.revision }));
    expect(published.status).toBe(200);
    expect(await publishedSettings()).toEqual(off);
    expect((await POST(request({ action: 'save', settings: { captionsEnabled: 1, voiceEnabled: true }, revision: (await published.json()).revision }))).status).toBe(422);
    expect((await POST(request({ action: 'delete', settings: off, revision }))).status).toBe(400);
  });
});
