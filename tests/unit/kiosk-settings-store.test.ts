// Ownership: the kiosk settings store and admin route (captions / voice switches, low reach strip height). Uses a throwaway store under the OS temp dir (TEMP=E:\tmp\waysvg);
// it never touches .data/settings.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { GET, POST } from '../../apps/web/app/api/admin/settings/route';
import { defaultSteppingCuration } from '../../apps/web/lib/low-reach-curation';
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
  it('defaults to captions and voice on and a 45 percent low reach strip, without creating a file', async () => {
    const file = await useStore();
    expect(await readSettingsState()).toEqual({ draft: DEFAULT_KIOSK_SETTINGS, published: DEFAULT_KIOSK_SETTINGS });
    expect(await publishedSettings()).toEqual({ captionsEnabled: true, voiceEnabled: true, brailleEnabled: false, signsEnabled: false, lowReachStripHeight: 45, lowReachStepping: defaultSteppingCuration() });
    await expect(readFile(file)).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('saves a draft without changing what the kiosk reads, then publishes', async () => {
    await useStore();
    const first = await readSettingsState();
    const off = { captionsEnabled: false, voiceEnabled: false, brailleEnabled: false, signsEnabled: false, lowReachStripHeight: 45, lowReachStepping: defaultSteppingCuration() };
    const revision = await writeSettingsState({ draft: off, published: first.published }, settingsRevision(first));
    expect(await publishedSettings()).toEqual(DEFAULT_KIOSK_SETTINGS);
    expect((await readSettingsState()).draft).toEqual(off);
    await writeSettingsState({ draft: off, published: off }, revision);
    expect(await publishedSettings()).toEqual(off);
  });

  it('rejects a stale revision and keeps the file', async () => {
    const file = await useStore();
    const state = await readSettingsState();
    await writeSettingsState({ draft: { captionsEnabled: false, voiceEnabled: true, brailleEnabled: false, signsEnabled: false, lowReachStripHeight: 45, lowReachStepping: defaultSteppingCuration() }, published: state.published }, settingsRevision(state));
    const before = await readFile(file, 'utf8');
    await expect(writeSettingsState({ draft: state.draft, published: state.published }, settingsRevision(state))).rejects.toBeInstanceOf(StaleSettingsRevisionError);
    expect(await readFile(file, 'utf8')).toBe(before);
  });

  it('validates the shape: two booleans and a strip height of 30 to 60', () => {
    const ok = { captionsEnabled: false, voiceEnabled: true, brailleEnabled: false, signsEnabled: false, lowReachStripHeight: 45, lowReachStepping: defaultSteppingCuration() };
    for (const bad of [null, [], {}, { captionsEnabled: true }, { captionsEnabled: true, voiceEnabled: true }, { ...ok, captionsEnabled: 'yes' }, { ...ok, extra: 1 },
      { ...ok, lowReachStripHeight: 29 }, { ...ok, lowReachStripHeight: 61 }, { ...ok, lowReachStripHeight: 45.5 }, { ...ok, lowReachStripHeight: '45' }, { ...ok, lowReachStripHeight: Number.NaN }]) expect(() => validateKioskSettings(bad), JSON.stringify(bad)).toThrow();
    expect(validateKioskSettings(ok)).toEqual(ok);
    expect(validateKioskSettings({ ...ok, lowReachStripHeight: 30 }).lowReachStripHeight).toBe(30);
    expect(validateKioskSettings({ ...ok, lowReachStripHeight: 60 }).lowReachStripHeight).toBe(60);
  });

  it('keeps the strip height through draft, publish and the kiosk read; a store written before the setting existed gets the default', async () => {
    const file = await useStore();
    const first = await readSettingsState();
    const tall = { ...DEFAULT_KIOSK_SETTINGS, lowReachStripHeight: 55, lowReachStepping: defaultSteppingCuration() };
    const revision = await writeSettingsState({ draft: tall, published: first.published }, settingsRevision(first));
    expect((await publishedSettings()).lowReachStripHeight).toBe(45);
    expect((await readSettingsState()).draft.lowReachStripHeight).toBe(55);
    await writeSettingsState({ draft: tall, published: tall }, revision);
    expect((await publishedSettings()).lowReachStripHeight).toBe(55);
    await writeFile(file, JSON.stringify({ draft: { captionsEnabled: true, voiceEnabled: false }, published: { captionsEnabled: true, voiceEnabled: true } }));
    expect(await readSettingsState()).toEqual({ draft: { captionsEnabled: true, voiceEnabled: false, brailleEnabled: false, signsEnabled: false, lowReachStripHeight: 45, lowReachStepping: defaultSteppingCuration() }, published: DEFAULT_KIOSK_SETTINGS });
  });

  it('falls back to the defaults for the kiosk when the file is corrupt, but the admin read fails loudly', async () => {
    const file = await useStore();
    await writeFile(file, '{not json');
    expect(await publishedSettings()).toEqual(DEFAULT_KIOSK_SETTINGS);
    await expect(readSettingsState()).rejects.toThrow();
  });
});

describe('low reach stepping curation (D037)', () => {
  const base = { captionsEnabled: true, voiceEnabled: true, brailleEnabled: false, signsEnabled: false, lowReachStripHeight: 45 };
  const withStepping = (change: (value: ReturnType<typeof defaultSteppingCuration>) => unknown) => { const value = defaultSteppingCuration(); return { ...base, lowReachStepping: change(value) }; };

  it('defaults: laboratory, restroom and office on; circulation, service and other off; no overrides', () => {
    for (const floor of ['GF', '01', '02'] as const) expect(DEFAULT_KIOSK_SETTINGS.lowReachStepping[floor]).toEqual({ categories: { laboratory: true, restroom: true, office: true, circulation: false, service: false, other: false }, overrides: {} });
  });
  it('rejects unknown floors, unknown or non-boolean categories, unknown rooms, bad modes and rooms of another floor', () => {
    const bad = [
      withStepping(v => ({ ...v, '03': v.GF })),
      withStepping(v => { const { GF, ...rest } = v; return { ...rest }; }),
      withStepping(v => ({ ...v, GF: { ...v.GF, categories: { ...v.GF.categories, kitchen: true } } })),
      withStepping(v => ({ ...v, GF: { ...v.GF, categories: { ...v.GF.categories, office: 'yes' } } })),
      withStepping(v => ({ ...v, GF: { ...v.GF, overrides: { 'B03-GF-NOPE': 'include' } } })),
      withStepping(v => ({ ...v, GF: { ...v.GF, overrides: { 'B03-01-F-01': 'include' } } })),
      withStepping(v => ({ ...v, GF: { ...v.GF, overrides: { 'B03-GF-G-15': 'maybe' } } })),
      withStepping(v => ({ ...v, GF: { ...v.GF, extra: 1 } })),
    ];
    for (const value of bad) expect(() => validateKioskSettings(value)).toThrow();
  });
  it('accepts overrides for rooms that exist on that floor', () => {
    const ok = validateKioskSettings(withStepping(v => ({ ...v, GF: { ...v.GF, overrides: { 'B03-GF-G-15': 'exclude', 'B03-GF-G-06': 'include' } } })));
    expect(ok.lowReachStepping.GF.overrides).toEqual({ 'B03-GF-G-15': 'exclude', 'B03-GF-G-06': 'include' });
  });
  it('a store written before the key existed reads as the defaults; draft and publish keep the curation apart', async () => {
    const file = await useStore();
    await writeFile(file, JSON.stringify({ draft: { captionsEnabled: true, voiceEnabled: true, brailleEnabled: false, signsEnabled: false, lowReachStripHeight: 40 }, published: { captionsEnabled: true, voiceEnabled: true } }));
    const legacy = await readSettingsState();
    expect(legacy.draft.lowReachStepping).toEqual(defaultSteppingCuration()); expect(legacy.published.lowReachStepping).toEqual(defaultSteppingCuration());
    const draft = validateKioskSettings(withStepping(v => ({ ...v, '01': { ...v['01'], categories: { ...v['01'].categories, service: true } } })));
    const revision = await writeSettingsState({ draft, published: legacy.published }, settingsRevision(legacy));
    expect((await publishedSettings()).lowReachStepping['01'].categories.service).toBe(false);
    await writeSettingsState({ draft, published: draft }, revision);
    expect((await publishedSettings()).lowReachStepping['01'].categories.service).toBe(true);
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
    const off = { captionsEnabled: false, voiceEnabled: false, brailleEnabled: false, signsEnabled: false, lowReachStripHeight: 52, lowReachStepping: defaultSteppingCuration() };
    const saved = await POST(request({ action: 'save', settings: off, revision }));
    expect(saved.status).toBe(200);
    const savedBody = await saved.json();
    expect(savedBody.published).toEqual(DEFAULT_KIOSK_SETTINGS);
    expect((await POST(request({ action: 'publish', settings: off, revision }))).status).toBe(409);
    const published = await POST(request({ action: 'publish', settings: off, revision: savedBody.revision }));
    expect(published.status).toBe(200);
    expect(await publishedSettings()).toEqual(off);
    expect((await POST(request({ action: 'save', settings: { captionsEnabled: 1, voiceEnabled: true, brailleEnabled: false, signsEnabled: false, lowReachStripHeight: 45, lowReachStepping: defaultSteppingCuration() }, revision: (await published.json()).revision }))).status).toBe(422);
    expect((await POST(request({ action: 'save', settings: { ...off, lowReachStripHeight: 90, lowReachStepping: defaultSteppingCuration() }, revision: (await readSettingsState().then(settingsRevision)) }))).status).toBe(422);
    expect((await POST(request({ action: 'delete', settings: off, revision }))).status).toBe(400);
  });
});

describe('Braille and sign-language switches (D055)', () => {
  it('default to off, and a store written before they existed reads them as off', async () => {
    expect(DEFAULT_KIOSK_SETTINGS.brailleEnabled).toBe(false); expect(DEFAULT_KIOSK_SETTINGS.signsEnabled).toBe(false);
    const file = await useStore();
    await writeFile(file, JSON.stringify({ draft: { captionsEnabled: true, voiceEnabled: true }, published: { captionsEnabled: true, voiceEnabled: true } }));
    const state = await readSettingsState();
    expect(state.published.brailleEnabled).toBe(false); expect(state.published.signsEnabled).toBe(false);
  });
  it('must be booleans, and round-trip when on', () => {
    const ok = { ...DEFAULT_KIOSK_SETTINGS, brailleEnabled: true, signsEnabled: true };
    expect(validateKioskSettings(ok).brailleEnabled).toBe(true); expect(validateKioskSettings(ok).signsEnabled).toBe(true);
    expect(() => validateKioskSettings({ ...ok, brailleEnabled: 'yes' })).toThrow();
    expect(() => validateKioskSettings({ ...ok, signsEnabled: 1 })).toThrow();
  });
});
