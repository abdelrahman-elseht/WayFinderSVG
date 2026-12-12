# scripts/perf/map-raster

Measurement and evidence tools for the map raster derivative (generator: `scripts/integration/map-raster.mjs`). They read repo assets and write only to the output folder you pass; they change nothing under `apps/`.

- `quality-report.mjs` lossless vs 12/24/48 KB AVIF crops, SSIM and mean absolute difference, 1920x1080 before/after drawing layer with block outlines.
- `block-leak-check.mjs` counts ink pixels inside the eroded block-footprint union of the shipped AVIF (target 0, threshold 50). Exits non-zero on failure.
- `decode-bench.mjs` old SVG path vs raster fetch + `createImageBitmap` under 6x CPU throttle at 1920x1080.

Run with `TEMP`/`TMP` on `E:`. Evidence lives in `artifacts/perf/map-raster-2026-12-12/`.
- `loader-check.mjs` AVIF vs SVG-fallback screenshots per floor at 1920x1080 with pixel diff; needs a dev server (pass base URL).
