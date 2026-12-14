// Owns: zoom tiers, legibility limits, and the per-floor+language layout cache that feeds RoofNames.tsx.
// Does not own: the fit algorithm (roofTextLayout.ts), GPU model building (roofNamesModel.ts) or React wiring.
import { cameraScreenBasis, fontLimitPlan, layoutRoofLabel, layoutRoofLabels, type MeasureLine, type RoofLabelInput, type RoofLabelLayout } from './roofTextLayout';

/** Camera zoom (px per world unit) multipliers of the default fit at which a richer layout is used (see D021). */
export const ROOF_TIER_ZOOMS = [1, 1.7, 3] as const;
/** Smaller-axis em, in px at the tier's zoom: below this a glyph is not legible on the squashed roof plane. */
export const MIN_EM_PX = 9;
/** Largest em in px at tier 0, in world units for every tier so capped text never jumps between tiers. */
export const MAX_EM_PX = 14;
/** Below this fraction of the default-fit zoom roof names are hidden rather than drawn illegibly small. */
export const HIDE_BELOW = .78;

const SCALE = 100;
export const CAMERA_OFFSET_XYZ = [5, 30, 22] as const;
const basis = cameraScreenBasis(CAMERA_OFFSET_XYZ);
const cache = new Map<string, RoofLabelLayout[]>();
const MAX_CACHE = 24;

export function planKey(floorId: string, language: string, refPx: number, inputs: readonly RoofLabelInput[]) {
  return `${floorId}|${language}|${Math.round(refPx * 10)}|${inputs.map(i => `${i.id}:${i.name}:${i.code}:${i.polygon.length}:${i.hidden ? 'h' : ''}${i.content ?? ''}${i.size ?? ''}`).join(',')}`;
}

const layoutOptionsFor = (refPx: number, tier: number) => ({ pxPerPlan: refPx * ROOF_TIER_ZOOMS[tier] / SCALE, minEmPx: MIN_EM_PX, maxFontPlan: fontLimitPlan(basis, refPx / SCALE, MAX_EM_PX), basis });
const remember = (tierKey: string, layouts: RoofLabelLayout[]) => {
  cache.set(tierKey, layouts);
  if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value!);
};

/** Layouts of tiers 0..count-1. refPx = screen px per world unit at the default zoom of the current canvas. */
export function planRoofLayouts(key: string, inputs: readonly RoofLabelInput[], measure: MeasureLine, refPx: number, count: number): RoofLabelLayout[][] {
  const tiers: RoofLabelLayout[][] = [];
  for (let tier = 0; tier < count; tier++) {
    const tierKey = `${key}#${tier}`;
    let layouts = cache.get(tierKey);
    if (!layouts) { layouts = layoutRoofLabels(inputs, measure, layoutOptionsFor(refPx, tier)); remember(tierKey, layouts); }
    tiers.push(layouts);
  }
  return tiers;
}

/** Same layouts as planRoofLayouts, produced a few labels at a time (idle slices). `step` returns true when every tier is cached. */
export function roofPlanStepper(key: string, inputs: readonly RoofLabelInput[], measure: MeasureLine, refPx: number, count: number, hasTime: () => boolean = () => true) {
  let tier = 0; let next = 0; let partial: RoofLabelLayout[] = [];
  return {
    step(): boolean {
      while (tier < count) {
        const tierKey = `${key}#${tier}`;
        if (cache.has(tierKey)) { tier++; next = 0; partial = []; continue; }
        const options = layoutOptionsFor(refPx, tier);
        while (next < inputs.length) {
          partial.push(layoutRoofLabel(inputs[next++], measure, options));
          if (!hasTime()) return false;
        }
        remember(tierKey, partial); tier++; next = 0; partial = [];
        if (!hasTime()) return tier >= count;
      }
      return true;
    },
  };
}
export const hasPlannedTiers = (key: string, count: number) => Array.from({ length: count }, (_, t) => cache.has(`${key}#${t}`)).every(Boolean);

/** Nominal kiosk canvas at 1920x1080 (map column), used by the CMS preview to lay text out exactly as the map's default zoom. */
export const KIOSK_REFERENCE_CANVAS = { width: 1496, height: 733 } as const;
export const defaultRefPx = (viewBox: readonly number[], width: number, height: number) => Math.min(width / (viewBox[2] / 100 * 1.13), height / (viewBox[3] / 100 * 1.26));
