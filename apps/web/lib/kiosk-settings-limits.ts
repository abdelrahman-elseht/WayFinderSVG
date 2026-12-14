// Owns: client-safe limits of the kiosk settings (no node imports, so the CMS panel can use them in the browser bundle).
// Validation and persistence live in kiosk-settings-store.ts, which re-exports these. Rules: docs/DATA_CONTRACTS.md "Kiosk settings".
/** Low reach strip height as a percentage of the screen height (D036). */
export const LOW_REACH_STRIP_MIN = 30;
export const LOW_REACH_STRIP_MAX = 60;
export const LOW_REACH_STRIP_DEFAULT = 45;
