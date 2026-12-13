// Owns: the building-level kiosk settings document (caption and voice switches): defaults, validation, draft/published state,
// revision hash, and locked atomic persistence under .data/settings (override: WAYFINDING_SETTINGS_STORE).
// Does not own: per-floor room content (content-store.ts), the admin route (app/api/admin/settings) or the CMS panel.
// Shape and rules: docs/DATA_CONTRACTS.md "Kiosk settings"; decision D026 in docs/DECISIONS.md.
import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { acquireLock, writeFileAtomic } from './atomic-file';

export type KioskSettings = { captionsEnabled: boolean; voiceEnabled: boolean };
export type SettingsStoreState = { draft: KioskSettings; published: KioskSettings };

export const DEFAULT_KIOSK_SETTINGS: Readonly<KioskSettings> = Object.freeze({ captionsEnabled: true, voiceEnabled: true });

export class StaleSettingsRevisionError extends Error {
  constructor() { super('Settings changed since they were loaded. Reload before saving.'); }
}

function storePath() {
  return process.env.WAYFINDING_SETTINGS_STORE
    ? path.resolve(process.env.WAYFINDING_SETTINGS_STORE)
    : path.join(process.cwd(), '.data', 'settings', 'B03-kiosk.json');
}

/** Exactly the two boolean keys; anything else is rejected rather than ignored. */
export function validateKioskSettings(value: unknown): KioskSettings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Settings must be an object');
  const record = value as Record<string, unknown>;
  const unknown = Object.keys(record).filter(key => key !== 'captionsEnabled' && key !== 'voiceEnabled');
  if (unknown.length) throw new Error(`Unknown setting: ${unknown.join(', ')}`);
  if (typeof record.captionsEnabled !== 'boolean' || typeof record.voiceEnabled !== 'boolean') {
    throw new Error('captionsEnabled and voiceEnabled must be booleans');
  }
  return { captionsEnabled: record.captionsEnabled, voiceEnabled: record.voiceEnabled };
}

function normalizeState(value: unknown): SettingsStoreState {
  const record = value as Partial<SettingsStoreState> | null;
  if (!record || typeof record !== 'object') throw new Error('Settings store must be an object');
  return { draft: validateKioskSettings(record.draft), published: validateKioskSettings(record.published) };
}

export function settingsRevision(state: SettingsStoreState): string {
  return createHash('sha256').update(JSON.stringify({ draft: state.draft, published: state.published })).digest('hex');
}

const defaults = (): SettingsStoreState => ({ draft: { ...DEFAULT_KIOSK_SETTINGS }, published: { ...DEFAULT_KIOSK_SETTINGS } });

export async function readSettingsState(): Promise<SettingsStoreState> {
  try {
    return normalizeState(JSON.parse(await readFile(storePath(), 'utf8')));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return defaults();
    throw error;
  }
}

/** What the kiosk uses. A missing store means the defaults; a corrupt one falls back to them too, so a bad file never blanks the kiosk. */
export async function publishedSettings(): Promise<KioskSettings> {
  try {
    return (await readSettingsState()).published;
  } catch {
    return { ...DEFAULT_KIOSK_SETTINGS };
  }
}

export async function writeSettingsState(state: SettingsStoreState, expectedRevision: string): Promise<string> {
  const next = normalizeState(state);
  const target = storePath();
  await mkdir(path.dirname(target), { recursive: true });
  const release = await acquireLock(`${target}.lock`, 'settings store');
  try {
    if (settingsRevision(await readSettingsState()) !== expectedRevision) throw new StaleSettingsRevisionError();
    await writeFileAtomic(target, `${JSON.stringify(next, null, 2)}\n`);
    return settingsRevision(next);
  } finally {
    await release();
  }
}
