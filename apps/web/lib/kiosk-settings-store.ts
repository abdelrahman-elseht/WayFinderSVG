// Owns: the building-level kiosk settings document (caption, voice, Braille and sign-language switches, low reach strip height): defaults, validation, draft/published state,
// revision hash, and locked atomic persistence under .data/settings (override: WAYFINDING_SETTINGS_STORE).
// Does not own: per-floor room content (content-store.ts), the admin route (app/api/admin/settings) or the CMS panel.
// Shape and rules: docs/DATA_CONTRACTS.md "Kiosk settings"; decision D026 in docs/DECISIONS.md.
import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { acquireLock, writeFileAtomic } from './atomic-file';

import { defaultSteppingCuration, validateSteppingCuration, type SteppingCuration } from './low-reach-curation';
import { CURATION_ROOM_IDS } from './low-reach-room-ids';
import { LOW_REACH_STRIP_DEFAULT, LOW_REACH_STRIP_MAX, LOW_REACH_STRIP_MIN } from './kiosk-settings-limits';
export { LOW_REACH_STRIP_MAX, LOW_REACH_STRIP_MIN };
export type KioskSettings = { captionsEnabled: boolean; voiceEnabled: boolean; brailleEnabled: boolean; signsEnabled: boolean; lowReachStripHeight: number; lowReachStepping: SteppingCuration };
export type SettingsStoreState = { draft: KioskSettings; published: KioskSettings };

export const DEFAULT_KIOSK_SETTINGS: Readonly<KioskSettings> = Object.freeze({ captionsEnabled: true, voiceEnabled: true, brailleEnabled: false, signsEnabled: false, lowReachStripHeight: LOW_REACH_STRIP_DEFAULT, lowReachStepping: defaultSteppingCuration() });

export class StaleSettingsRevisionError extends Error {
  constructor() { super('Settings changed since they were loaded. Reload before saving.'); }
}

function storePath() {
  return process.env.WAYFINDING_SETTINGS_STORE
    ? path.resolve(process.env.WAYFINDING_SETTINGS_STORE)
    : path.join(process.cwd(), '.data', 'settings', 'B03-kiosk.json');
}

const SETTING_KEYS = ['captionsEnabled', 'voiceEnabled', 'brailleEnabled', 'signsEnabled', 'lowReachStripHeight', 'lowReachStepping'];

/** Exactly the six keys (four booleans, the strip height, an integer 30-60, and the per-floor stepping curation, D037); anything else is rejected rather than ignored.
 * brailleEnabled / signsEnabled (D055) let the CMS hide the visitor Braille and sign-language options; both default to off. */
export function validateKioskSettings(value: unknown): KioskSettings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Settings must be an object');
  const record = value as Record<string, unknown>;
  const unknown = Object.keys(record).filter(key => !SETTING_KEYS.includes(key));
  if (unknown.length) throw new Error(`Unknown setting: ${unknown.join(', ')}`);
  if (typeof record.captionsEnabled !== 'boolean' || typeof record.voiceEnabled !== 'boolean') {
    throw new Error('captionsEnabled and voiceEnabled must be booleans');
  }
  if (typeof record.brailleEnabled !== 'boolean' || typeof record.signsEnabled !== 'boolean') {
    throw new Error('brailleEnabled and signsEnabled must be booleans');
  }
  const height = record.lowReachStripHeight;
  if (typeof height !== 'number' || !Number.isInteger(height) || height < LOW_REACH_STRIP_MIN || height > LOW_REACH_STRIP_MAX) {
    throw new Error(`lowReachStripHeight must be a whole number from ${LOW_REACH_STRIP_MIN} to ${LOW_REACH_STRIP_MAX}`);
  }
  return { captionsEnabled: record.captionsEnabled, voiceEnabled: record.voiceEnabled, brailleEnabled: record.brailleEnabled, signsEnabled: record.signsEnabled, lowReachStripHeight: height, lowReachStepping: validateSteppingCuration(record.lowReachStepping, CURATION_ROOM_IDS) };
}

/** A store file written before the strip height, the stepping curation or the Braille / sign switches existed lacks those keys: they get the defaults instead of failing. */
function withStoredDefaults(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const record = value as Record<string, unknown>;
  return { ...record, brailleEnabled: 'brailleEnabled' in record ? record.brailleEnabled : DEFAULT_KIOSK_SETTINGS.brailleEnabled, signsEnabled: 'signsEnabled' in record ? record.signsEnabled : DEFAULT_KIOSK_SETTINGS.signsEnabled, lowReachStripHeight: 'lowReachStripHeight' in record ? record.lowReachStripHeight : DEFAULT_KIOSK_SETTINGS.lowReachStripHeight, lowReachStepping: 'lowReachStepping' in record ? record.lowReachStepping : defaultSteppingCuration() };
}

function normalizeState(value: unknown): SettingsStoreState {
  const record = value as Partial<SettingsStoreState> | null;
  if (!record || typeof record !== 'object') throw new Error('Settings store must be an object');
  return { draft: validateKioskSettings(withStoredDefaults(record.draft)), published: validateKioskSettings(withStoredDefaults(record.published)) };
}

export function settingsRevision(state: SettingsStoreState): string {
  return createHash('sha256').update(JSON.stringify({ draft: state.draft, published: state.published })).digest('hex');
}

const freshDefaults = (): KioskSettings => ({ ...DEFAULT_KIOSK_SETTINGS, lowReachStepping: defaultSteppingCuration() });
const defaults = (): SettingsStoreState => ({ draft: freshDefaults(), published: freshDefaults() });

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
    return freshDefaults();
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
