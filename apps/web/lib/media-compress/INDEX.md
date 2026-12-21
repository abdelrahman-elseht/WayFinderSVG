# apps/web/lib/media-compress

Browser-side compression of CMS uploads (docs/DECISIONS.md D059). Client only, loaded lazily by `CmsEditor.upload()`; the kiosk never imports it.

- `constants.ts`: every tunable (longest-side caps, byte budgets, quality range, AVIF options, video limits).
- `plan.ts`: pure logic with unit tests (`tests/unit/media-compress.test.ts`): size math, binary quality search, encoder fallback, keep-the-original rule, status text. Safe to import statically.
- `index.ts`: `compressForUpload(file, kind, onProgress)`; dynamic-imports `image.ts` or `video.ts`.
- `image.ts`: decode (EXIF orientation), downscale, AVIF via worker, WebP fallback, original fallback.
- `avif-client.ts`, `avif-worker.ts`, `avif-protocol.ts`: single-thread `@jsquash/avif` encoder in a Web Worker; the `.wasm` is a hashed static asset.
- `video.ts`: `mediabunny` WebCodecs re-encode to at most 720p / 30 fps, MP4 H.264 else WebM, audio kept at 64 kbps when an encoder exists.
