# Map raster progress (stopped at usage limit)

## Done (evidence in this folder)
- Generator: scripts/integration/map-raster.mjs + scripts/integration/map_cut_mask.py (wired into `prepare`/`all`; `npm run raster:maps` forces). Writes master.display.svg + master.raster.avif per floor and apps/web/lib/map-raster-manifest.json. generator-output.log
- Budget one-value switch: RASTER_BYTE_BUDGET (47104 shipped), CANDIDATE_BYTE_BUDGET (35840, evidence only).
- Closed cut mask (footprint union buffered +r then -r, r = 0.9 * narrowest corridor / 2, data-derived). Numbers in generator-output.log and manifest `cut`.
- Runtime: apps/web/lib/map-raster.ts, FloorMap.tsx (fetch + createImageBitmap, SVG fallback, no backing texture, roofs plain), RoomBlockPreview.tsx, mapBlocks.ts, blockFootprint.ts (shared block selection).
- Evidence: quality/ (crops, compare-35-vs-46, drawing layers, similarity.json), block-leak.json (0 ink inside eroded closed mask on all floors), closed-mask/ (between-block and corridor-column crops, closed-mask-evidence.json: columns kept 217/217 GF, 146/146 01, 7/7 02), decode-bench.json (measured on the previous cut; same pipeline, sizes within 2 KB).
- Original master.svg hashes unchanged: original-svg-hashes-before/after.txt.
- docs/DECISIONS.md D016 added (still mentions only the footprint cut and not the gap closing; update one sentence).

## Finished 2026-12-12 (35 KB shipped)
- AVIFs: GF 34,939 / 01 35,560 / 02 35,740 bytes (<= 35,840); manifest matches (bytes, revision hashes). avif-35-sizes.txt, generator-output-35.log.
- Block leak: ink inside eroded closed mask 0 on GF/01/02 (block-leak-35.json). Corridor columns kept 217/217, 146/146, 7/7 (closed-mask-35.log).
- Original master.svg hashes identical (original-svg-hashes-after-35.txt).
- D016 updated to 35 KB.
- Loader browser check (scripts/perf/map-raster/loader-check.mjs, 1920x1080, AVIF vs .avif-blocked SVG fallback): orientation matches, no opaque background. Pixel diff GF 1.302%, 01 0.207%, 02 0.182% (loader-check/diff.json; GF diff is mostly HTML label text that varies between runs, not the texture). No loader code change needed.
- admin-floor-view.test.tsx: not caused by this slice (admin-floor-view.md).
- vitest-35.log: 2 files, 15 tests: 14 passed, 1 failed (the admin test); map-raster.test.ts passes. typecheck-35.log passes.
- decode-bench-35.json (6x throttle, median ms svg -> raster): GF 1601 -> 121, 01 843 -> 138, 02 1296 -> 103.

## Not done / notes
- Mitre-join corner artefact still present (not addressed).
- page.tsx SVG preload and WayfindingApp <img> preview still fetch the SVG (loader-check saw 1 master.svg request in AVIF mode); later slice.
- `npm run build` not run. @jsquash/avif not added to package.json (orchestrator).
- Known unrelated failures: public-navigation-bundle (2), map-blocks (1); live-data.qa OOM in full run.

## Verify commands (TEMP/TMP=E:\tmp\waysvg)
- npm run typecheck
- node scripts/integration/pipeline.mjs raster
- node scripts/perf/map-raster/block-leak-check.mjs out.json
- node scripts/perf/map-raster/closed-mask-evidence.mjs outDir
- node scripts/perf/map-raster/quality-report.mjs outDir
