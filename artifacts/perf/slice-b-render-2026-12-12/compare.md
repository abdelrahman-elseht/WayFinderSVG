# Slice B before / after

Method (same for both): `next dev` (dev build) on 127.0.0.1:3913, Chromium (SwiftShader), 1920x1080, CDP CPU throttle 6x, cache disabled, `measure.mjs`. Before = 1 run (`before.json`). After = 3 runs (`after.json`, per-run `after-r1..3.json`), median shown.
Background load: a low-priority (BelowNormal) Node test run (PID 50548, CPU time rose from ~99 s to ~767 s during measuring) was active for all after runs. Before-run background state is unknown.

| Metric | Before | After (median of 3) | Target | Result |
|---|---|---|---|---|
| React commits per 100 ms, same-floor playback (first 5 s) | 3.18 | 0.30 (0.30, 0.30, 0.30) | <= 1.0 | met |
| Same-floor playback fps | 4.4 | 9.5 (9.5, 9.5, 8.2) | >= 8.8 | met on median; run 3 was 8.2 |
| Cross-floor playback fps (window from click on the route choice to end) | 0.7 | 6.6 (6.6, 6.9, 6.3) | >= 1.4 | met |
| Cross-floor fps, playback only (after the route result shows) | not recorded | 11.1 (11.1, 12.0, 10.2) | - | extra |
| Floor switch GF to 01, first | 13474 ms | 2923 ms | report | - |
| Floor switch GF to 01, revisit (2nd) | 7330 ms | 1614 ms | report | - |
| master.svg requests on load | 1 | 0 | 0 | met |
| master.raster.avif requests on load | not recorded | 1 (GF) | 1 | met |
| raster requests over GF, 01, GF, 01 | not recorded | 1 for GF and 1 for 01 in all 3 runs | 1 per floor shown | met |

Caveats
- Dev build: absolute numbers are slower than production; compare only with numbers taken the same way.
- Same-floor window is shorter than before (about 6.7 s vs 21 s) (cause not investigated, possibly because slow frames stretched the old run); fps is frames per second inside each window.
- First measured cross-floor result (before the fix below) was 1.1 fps. Profile showed 2.7 s in `WayfindingApp.useMemo[visualRoute]` (route smoothing in `packages/routing`, run in render on the floor change mid-playback). Fix in `WayfindingApp.tsx`: smooth every loaded playback part once when the route is set (cached per part/graph), so the floor change reuses the result. Cross-floor fps went 1.1 to 6.6.
- Route compute after clicking the route choice still takes about 3 s at 6x (routing package, not slice B).
- Geometry reuse: `geometry-reuse.json`. GF to 01 builds 51 new geometries; every later switch (GF, 01, GF) builds 0 and hits the cache.
