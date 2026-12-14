// Owns: roof-name models built ahead of a floor switch (idle warm-up) and handed to RoofNames once.
// Does not own: building them (roofNamesModel.ts), when (floorWarmup.ts) or their disposal after use (RoofNames.tsx).
// An entry is valid only for the exact plan key, tier count, centre and theme object it was built for; anything else rebuilds.
import type { MapTheme } from '../a11y/colour-modes';
import type { RoofNamesModel } from './roofNamesModel';

type Entry = { key: string; theme: MapTheme; model: RoofNamesModel };
const entries: Entry[] = [];
const MAX_ENTRIES = 3;

export const roofModelKey = (planKey: string, tierCount: number, center: readonly number[]) => `${planKey}#${tierCount}@${center[0]},${center[1]}`;

export function putWarmRoofModel(key: string, theme: MapTheme, model: RoofNamesModel) {
  const at = entries.findIndex(entry => entry.key === key);
  if (at >= 0) entries.splice(at, 1)[0].model.dispose();
  entries.push({ key, theme, model });
  while (entries.length > MAX_ENTRIES) entries.shift()!.model.dispose();
}
export const hasWarmRoofModel = (key: string, theme: MapTheme) => entries.some(entry => entry.key === key && entry.theme === theme);

/** Removes and returns the model, or null when none was built for this key and theme. */
export function takeWarmRoofModel(key: string, theme: MapTheme): RoofNamesModel | null {
  const at = entries.findIndex(entry => entry.key === key && entry.theme === theme);
  return at >= 0 ? entries.splice(at, 1)[0].model : null;
}
