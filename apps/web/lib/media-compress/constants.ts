// Owns: every tunable of the CMS in-browser media compression, in one place. Pure values, no imports, safe in a worker.
// Docs: docs/DECISIONS.md (D059). Server-side limits stay in ../media-upload.ts (20 MB cap).
// The quality model (SSIM floor, grid search, rescue cap, encoder settings) is ported from NexTapCodex release/staging (0268f0a)
// workers/phase1-foundation/src/browser-media/{automatic-compression-worker.ts, quality-search.ts} and domain/media-slots.ts.

export type MediaKind = 'image' | 'video' | 'poster' | 'ad' | 'logo';

/**
 * A stored image slot: the largest box the kiosk ever paints the picture in, plus the byte caps of the quality search.
 * `width` x `height` is the box (CSS px = device px: the kiosk assumes a density of 1, no devicePixelRatio logic anywhere in apps/web).
 * The stored file is NOT cropped (the detail panel shows the whole picture with `object-fit: contain`; only the hero crops it with `cover`), it is
 * scaled so it still covers that box, see fitSlot() in plan.ts, never upscaled. `longSide` bounds a tall portrait photo, whose hero shows only a
 * landscape slice of it. `cap` is the byte cap of the normal search, `rescueCap` the larger cap used only when SSIM_FLOOR cannot be met under `cap`.
 */
export type ImageSlot = { width: number; height: number; longSide: number; cap: number; rescueCap: number };

/**
 * Room photo (`image`). Largest real display boxes, measured with Chromium on this repo (deviceScaleFactor 1, 1:1 CSS px = device px; no devicePixelRatio logic exists in apps/web):
 *   floating card hero   320 x 196 x fitZoom (popupModel.ts: min(height/1080, width*.22/320) clamped .8..2.4): 320x196 at 1920x1080, 640x392 at 3840x2160, 768x470 at the 2.4 maximum;
 *   low-reach dock hero  663 x 359 at 1920x1080 (38 % of the 45 dvh strip, low-reach.css), 904 x 221 at 1080x1920, 1344 x 756 at 3840x2160 (--qa-scale 1.75);
 *   detail panel / preview image: width of its column, max-height 240, object-fit: contain (smaller than any hero).
 * The largest box the kiosk supports is the 4K dock hero (1344 wide); the 1920x1080 kiosk's is the dock hero (663 wide) and the floating card is at most 768 wide.
 * 1152 x 705 = 1.5 x the 768 x 470 maximum floating hero: 1.74x the 1080p dock hero (sharp even at a density of 1.5), 1.17x short of the 4K dock hero (enlarged 1.17x).
 * `longSide` 1152 keeps a tall portrait photo to about 1 MP (3:4 -> 864 x 1152): the hero shows only a landscape slice of it. With SSIM_FLOOR 0.96 the average stored photo is ~30 KB (NexTap's 14 photo samples; D059). At the 0.95 floor 768 wide gave 20 KB
 * (sharper than the 1080p kiosk can show, but nothing for the 4K dock), 960 wide 24 KB (all at the 0.95 floor; see SSIM_FLOOR).
 */
export const IMAGE_SLOT: ImageSlot = { width: 1152, height: 705, longSide: 1152, cap: 48 * 1024, rescueCap: 72 * 1024 };

/**
 * Sign-language poster. It sits in `.sign-language-player-wrap` (globals.css): 16:9, inside a dialog at most 760 px wide with 24 px side margins, so at most
 * 712 x 400 CSS px, `object-fit: contain`, the same on a 4K kiosk (the dialog width is in px, not scaled). A poster is one video frame (the video is at most
 * 1280 px wide), so 960 x 540 (16:9, 1.35x the box) is it: never cropped, never upscaled.
 */
export const POSTER_SLOT: ImageSlot = { width: 960, height: 540, longSide: 960, cap: 36 * 1024, rescueCap: 52 * 1024 };
/**
 * An ad picture fills a whole screen (spec 004 T412, D082). 1920 x 1080 covers a Full HD screen in either direction: fitSlot() keeps a 1080 x 1920 portrait picture whole.
 * A 4K screen enlarges it, as it does an ad video (720p); raise both together once a 4K screen is measured to cope. The box is 2.55 times the room photo's, and an ad
 * has small text and hard edges, so its caps are about 4 times larger: at most 200 KB (about 1 s at 1.6 Mbps), 320 KB when the quality floor needs it.
 */
export const AD_SLOT: ImageSlot = { width: 1920, height: 1080, longSide: 1920, cap: 200 * 1024, rescueCap: 320 * 1024 };
/**
 * Shop logo (`logo.ts`, D090). `side` is the square file it is stored in: the logo is scaled to fit inside it (never cropped, never upscaled) and centred on
 * transparent pixels. Largest box it is painted in: the 72 px card badge at the card's 2.4 maximum zoom = 173 px; list rows are 40 px (70 px on a 4K
 * low reach strip). `cap` and `rescueCap` are the same: a hard promise that no re-encoded logo over 5000 bytes is stored, whatever it shows (a logo that is
 * really a photograph drops quality instead).
 */
export const LOGO_SLOT = { side: 192, cap: 5000, rescueCap: 5000 } as const;
/** AVIF settings of a logo: full colour resolution (4:4:4), because 4:2:0 leaves coloured fringes around flat shapes and small letters. */
export const LOGO_AVIF_SUBSAMPLE = 3;
/**
 * Highest first: the first level that fits the cap wins. The photo search looks for the SMALLEST file above SSIM_FLOOR, which for a logo is a 1 KB file with
 * visibly ragged letters (quality 16, SSIM 0.964 on the sample wordmark); under a 5000 byte cap the bytes saved are worth less than clean edges. Removing the
 * edge noise first (clean-edges.ts) is what makes the high levels fit: on a one-colour script mark at 192 px the best level under 5000 bytes went from
 * q40 (4980 B, SSIM 0.9916) to q85 (4824 B, SSIM 0.9987).
 */
export const LOGO_AVIF_QUALITIES = [85, 80, 75, 70, 65, 60, 55, 50, 45, 40, 35, 30, 25, 20] as const;
const SLOTS: Record<Exclude<MediaKind, 'video' | 'logo'>, ImageSlot> = {
  image: IMAGE_SLOT,
  poster: POSTER_SLOT,
  ad: AD_SLOT,
};
export const slotFor = (kind: Exclude<MediaKind, 'video' | 'logo'>): ImageSlot => SLOTS[kind];

/**
 * The quality floor: the stored picture must reach this structural similarity to the resized original (NexTap SSIM_FLOOR is 0.95). WayFinder uses 0.96: the
 * slot is larger than NexTap's phone slots, and measured on NexTap's 14 photo samples at this slot the mean stored file is 24 KB at 0.95, 30 KB at 0.96 and 38 KB
 * at 0.97 (D059), so 0.96 spends the ~30 KB target on quality (visibly less smoothing of dark, fine textures) instead of leaving it unused. Set 0.95 for NexTap's value.
 */
export const SSIM_FLOOR = 0.96;

/**
 * AVIF settings of every encode (NexTap encodeAt, photos). `subsample` 1 = 4:2:0 (jsquash: 1 4:2:0, 2 4:2:2, 3 4:4:4; v1 used 2 = 4:2:2, which cost
 * about 15 % more bytes for chroma a photo does not need), `tune` 2 = AVIFTune.ssim (matches the SSIM gate), sharp YUV on, no alpha plane quality override, 8 bit.
 * The speed is a separate argument because the rescue re-encode uses a slower one.
 */
export const AVIF_OPTIONS = { qualityAlpha: -1, bitDepth: 8, subsample: 1, enableSharpYUV: true, tune: 2 } as const;
/** Encoder speed of the searches (0 slowest .. 10 fastest). 6 is the NexTap "full" speed (files ~10 % smaller than speed 10 at the same SSIM). */
export const AVIF_SPEED = 6;
/** Speed of the single re-encode that tries to rescue a photo that is still below SSIM_FLOOR at the largest level fitting the rescue cap (NexTap: +0.004 SSIM, about 5x slower). */
export const AVIF_RESCUE_SPEED = 5;

/**
 * The quality grid of the first search (NexTap: photos start at 50, step 5, floor 35, ceiling 70; widened here because the caps differ and speed 6
 * reaches the floor at lower levels). The search walks from `start` and encodes only the levels around the answer, then FINE_STEPS refine below the winner.
 */
export const AVIF_GRID = { start: 50, min: 20, max: 80, step: 5 } as const;
/** Levels between two grid steps that the refinement bisects (step 5 leaves 4 untested levels below the winner: 2 more encodes find the lowest passing one). */
export const AVIF_REFINE = true;
/** Qualities of the last resort, highest first (NexTap searchDegraded): the first that fits the cap wins, even below SSIM_FLOOR. */
export const AVIF_LAST_RESORT_QUALITIES = [30, 25, 20, 15, 10, 5, 0] as const;
/** The rescue search covers every level in this range (NexTap searchRescueQuality 0..90). */
export const AVIF_RESCUE_RANGE = { min: 0, max: 90 } as const;

/** WebP fallback (canvas encoder; only when AVIF cannot reach the floor under the cap or is unavailable): ascending, the first level that fits the cap and reaches the same SSIM floor wins. */
export const WEBP_QUALITIES = [40, 45, 50, 55, 60, 65, 70, 75, 80, 85] as const;
/** WebP last resort, only when AVIF is unavailable: highest first, the first file that fits the rescue cap wins, whatever its SSIM. */
export const WEBP_LAST_RESORT_QUALITIES = [35, 30, 25, 20, 15, 10, 5, 0] as const;

// Videos (video-engine.ts): each video gets the lowest bitrate that still looks like its source, instead of one fixed bitrate for every video.
/** The size box: inside 1920x1080 (portrait likewise), never upscaled. The card's large view is at most 60% of a 4K screen and ads fill a 1080p one. */
export const VIDEO_BOX = { long: 1920, short: 1080 } as const;
/** Sign language: its dialog is 712 px wide, so 720p. Also the step down when a video cannot reach the target under the size limit. */
export const VIDEO_BOX_SMALL = { long: 1280, short: 720 } as const;
/** The source frame rate is kept up to this. */
export const VIDEO_MAX_FPS = 60;
/** H.264 that already plays everywhere is stored without a search only when its average video bitrate is at most this many bits per pixel per frame
 * (about 5 Mbps at 1080p30, 4 at 1080p24): there is little left to save there. Phones record at 16 to 20 Mbps, which the search does lower. */
export const VIDEO_KEEP_BPP = .08;
/** A new H.264 file replaces original H.264 data only when it is at least this much smaller: else the original, which loses nothing, is stored. */
export const VIDEO_REENCODE_SAVING = .15;
/**
 * The quality target, SSIM of luma against the source resized to the stored size: the mean over the sampled frames and the worst 5% of them.
 * Measured on 1080p film footage with Chromium's encoders: the former 720p 1.2 Mbps H.264 scored .945/.923 on a busy scene (visibly soft),
 * .985/.981 is where H.264 at 8 Mbps and AV1 at 4 to 5 Mbps sit, with no visible loss.
 */
export const VIDEO_TARGET = { mean: .985, p5: .98 } as const;
/** How far under the target a finished file may measure before the editor is told. */
export const VIDEO_SCORE_NOISE = .001;
/** Seconds of each sample the bitrate search encodes, and where in the video they start (shares of its length). The busiest stretch is added. */
export const VIDEO_SAMPLE_SECONDS = 1.5;
export const VIDEO_SEARCH_AT = [.12, .5, .82] as const;
/** The finished file is checked elsewhere than the search looked. */
export const VIDEO_CHECK_AT = [.3, .68] as const;
/** Frames encoded ahead of each sample and not scored: an encoder starting cold spends its first frames finding its rate (they scored .03 under the
 * rest), which a whole video does only once. Scoring them made every search overshoot: a busy film got 20 Mbps where 10 passes. */
export const VIDEO_WARMUP_SECONDS = .5;
/** Samples tried side by side at most (and never more than half the processor's threads): each holds its own decoder and encoder. */
export const VIDEO_PARALLEL_SAMPLES = 4;
/** The most memory the sample pictures of the search take, kept so that each try does not decode and resize them again (about two thirds of a try's
 * time): every frame of four samples at 720p, about half of them at 1080p. Halved on a computer that reports under 8 GB. */
export const VIDEO_FRAME_CACHE_BYTES = 768 * 1024 * 1024;
/** Frames scored per sample: full-size SSIM of every frame would cost more time than the encode. */
export const VIDEO_FRAMES_PER_SAMPLE = 10;
/** Where the search starts, in bits per pixel per second of video (1080p24: H.264 about 5 Mbps, AV1 about 2.5), and how far it may go from there. */
export const VIDEO_START_BPP = { avc: .1, av1: .05, vp9: .06 } as const;
export const VIDEO_SEARCH_RANGE = { down: 16, up: 6 } as const;
/** The search stops once the passing and failing bitrates are this close, or after this many encodes. */
export const VIDEO_SEARCH_PRECISION = 1.15;
export const VIDEO_SEARCH_STEPS = 7;
/** The next bitrate is read off a straight line through log(distortion, 1 - SSIM) against log(bitrate). With one point this slope is assumed (measured
 * on film: -.3 to -.6); a passing point whose distortion is this share of the allowed one or more is close enough to stop; each guess aims a little
 * under the allowed distortion so that it lands on the passing side. */
export const VIDEO_SEARCH_SLOPE = -.6;
export const VIDEO_SEARCH_CLOSE = .93;
export const VIDEO_SEARCH_AIM = .96;
/** AV1 and VP9 need about this share of the H.264 bitrate: where the second codec's search starts. */
export const VIDEO_MODERN_START = { av1: .5, vp9: .65 } as const;
/** The one step up when the finished file misses the target on the check samples. */
export const VIDEO_STEP_UP = 1.25;
export const VIDEO_KEYFRAME_SECONDS = 5;
export const AUDIO_BITRATE = 128_000;
/** A second file in a newer codec (AV1, else VP9) is stored only when it is at least this much smaller than the H.264 one. */
export const VIDEO_MODERN_SAVING = .15;
/** The server's limit for one video file (../media-upload.ts, MAX_VIDEO_BYTES). The search aims a little under it: a bitrate is a target, not a promise. */
export const VIDEO_MAX_BYTES = 60 * 1024 * 1024;
export const VIDEO_SIZE_MARGIN = .95;

/** Inputs larger than this are refused before decoding (the browser would run out of memory long before the server cap matters). */
export const MAX_INPUT_BYTES = 500 * 1024 * 1024;
