# D2 notes
Attribution (no-mangle profiles, profile-before-nomangle / profile-after2):
- S3 first switch 1164 ms was mostly the server: /api/navigation/01 took 0.75 s per request because content-store re-validated the whole floor bundle twice when no CMS store file exists. Cached now (13 ms after the first request; page TTFB 1.2 s -> 35 ms).
- S2 largest task (427 ms) was not the floor switch but the click: route smoothing (smoother build + per-part smoothing, 185 of 673 profile-ms), findRoute fingerprint/prepare, route-line shader link (~120).
- Floor switch itself: block extrude (33), roof layout tier 0 (38), 400 ms later roof tier re-plan + model rebuild, KioskCanvas configure()/setSize on every parent render (39-59), then native (program) time ~200-240 ms that was NOT removed (GL buffer/texture/program work during the first render of the new floor).
Changes: lib/content-store.ts (absent-store cache), lib/idle-queue.ts, lib/floor-bundle-prefetch.ts, lib/route-smoother-cache.ts, map-render/{sceneModel,floorWarmup,roofModelCache,roofMeasure}.ts, roofPlan.ts (stepper), RoofNames.tsx, FloorMap.tsx, KioskCanvas.tsx (configure only on size/frameloop change), WayfindingApp.tsx (prefetch, cached transition routes, idle pre-smoothing, only the active part smoothed at click).
Harness caveat: the harness acts within ~100 ms of map ready (S3) and of the dialog showing (S2), before idle work can finish; compare-dwell.md shows the same scenarios with a 3 s / 2.5 s wait (not the harness default).
S3 long-task sum +-1 s includes cold-load tasks just before the switch (faster load now puts them inside the window), so it did not fall.
Same-floor S1 tap_to_route_visible (1228 ms) is not an animation: it is bundle fetch + route compute; playback starts after .route-result.ok. Now 806.
Not done: route parity compare (no routing package code changed); preview of Floor 02 warm; native GL time at the switch; 4K pixel diff (1080p only, 0 differing pixels).
