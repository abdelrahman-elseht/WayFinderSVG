# apps/web/lib/media-compress

Browser-side compression of CMS uploads (docs/DECISIONS.md D059). Client only, loaded lazily by `CmsEditor.upload()`; the kiosk never imports it.

- `constants.ts`: every tunable (image/poster/ad slot sizes and caps with the measured kiosk boxes, SSIM floor, AVIF options and speeds, quality grid, WebP levels, video limits).
- `plan.ts`: pure logic with unit tests (`tests/unit/media-compress.test.ts`): slot size math (`fitSlot`), the fallback ladder (`selectRendition`), encoder fallback, keep-the-original rule, status text. Safe to import statically.
- `quality-search.ts`: pure SSIM-gated quality search ported from NexTapCodex (grid search, refinement between steps, rescue search, last resort); tests in `tests/unit/media-compress-search.test.ts`.
- `ssim.ts`: the structural-similarity score (luma, 8x8 blocks) the gate uses. Pure.
- `index.ts`: `compressForUpload(file, kind, onProgress)`; dynamic-imports `image.ts` or `video.ts`.
- `image.ts`: decode (EXIF orientation), halving downscale to the slot size (never up, never cropped), the stages: AVIF (worker) under the cap, WebP with the same gate, AVIF under the rescue cap, last resort; original when nothing is smaller.
- `logo.ts`: shop logos (D090): fitted into a 192 px square, transparency kept, never stored over 5000 bytes; lossless WebP first, then AVIF at 4:4:4 at the highest level that fits, encoded from cleaned pixels and measured on white and on black against the uncleaned ones.
- `clean-edges.ts`: pure; removes the colour rounding noise of semi-transparent edge pixels (no visible colour moves more than 2 levels, alpha untouched). Used by `logo.ts` only.
- `avif-client.ts`, `avif-worker.ts`, `avif-protocol.ts`: single-thread `@jsquash/avif` encoder in a Web Worker that also decodes each candidate and scores it against the resized reference; the `.wasm` is a hashed static asset.
- `video.ts`: `mediabunny` WebCodecs re-encode to at most 720p / 30 fps, MP4 H.264 else WebM, audio kept at 64 kbps when an encoder exists.
