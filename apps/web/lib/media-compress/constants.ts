// Owns: every tunable of the CMS in-browser media compression, in one place. Pure values, no imports, safe in a worker.
// Docs: docs/DECISIONS.md (D-media-compression). Server-side limits stay in ../media-upload.ts (20 MB cap).

export type MediaKind = 'image' | 'video' | 'poster';

/**
 * Longest side of a stored image, in px. The widest place a CMS image is shown is the room card hero
 * (components/room-popup/popupModel.ts: cardW 320 x fitZoom up to 2.4 = 768 CSS px wide, heroH 196 x 2.4 = 470 px tall), plus the
 * detail panel (max-height 240 px, full column width). 2x the 768 px maximum is 1536 px, rounded up to 1600, which keeps the
 * hero sharp on a 2x-density kiosk panel. Never upscaled.
 */
export const IMAGE_MAX_SIDE = 1600;
/** A poster is shown inside the sign-language dialog (max 760 CSS px wide) and must match a video that is at most 1280 px wide. */
export const POSTER_MAX_SIDE = 1280;
export const maxSideFor = (kind: MediaKind) => (kind === 'poster' ? POSTER_MAX_SIDE : IMAGE_MAX_SIDE);

/** Byte budget the quality search aims for (it picks the highest quality that fits). */
export const IMAGE_BYTE_BUDGET = 120 * 1024;
export const POSTER_BYTE_BUDGET = 80 * 1024;
export const byteBudgetFor = (kind: MediaKind) => (kind === 'poster' ? POSTER_BYTE_BUDGET : IMAGE_BYTE_BUDGET);

/** Quality search range. The floor keeps a busy photo from being crushed into blocks even when it cannot reach the budget. */
export const AVIF_QUALITY_MIN = 30;
export const AVIF_QUALITY_MAX = 80;
export const WEBP_QUALITY_MIN = 45;
export const WEBP_QUALITY_MAX = 90;

/**
 * Same settings as the Compression app and scripts/integration/map-raster.mjs (AVIF_OPTIONS there); speed 6 is the offline value
 * (smaller files) rather than the Compression app's interactive 10.
 */
export const AVIF_OPTIONS = { speed: 6, qualityAlpha: -1, bitDepth: 8, subsample: 2, enableSharpYUV: true } as const;

/** Video target: fits in 1280x720 (720x1280 portrait), at most 30 fps, about 1.2 Mbps video and 64 kbps audio. */
export const VIDEO_MAX_LONG_SIDE = 1280;
export const VIDEO_MAX_SHORT_SIDE = 720;
export const VIDEO_MAX_FPS = 30;
export const VIDEO_BITRATE = 1_200_000;
export const AUDIO_BITRATE = 64_000;

/** Inputs larger than this are refused before decoding (the browser would run out of memory long before the server cap matters). */
export const MAX_INPUT_BYTES = 500 * 1024 * 1024;
