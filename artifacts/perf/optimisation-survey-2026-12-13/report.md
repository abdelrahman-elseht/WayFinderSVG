# Optimisation survey, 2026-12-13 (read-only)

Goal: route playback and floor crossing ~3x lighter at 3x CPU throttle, 1080p and 4K, real GPU. Nothing was run in a browser. Estimates scale earlier 6x dev-build numbers and are unverified.

## Ranked items (estimated saving at 3x)
| # | Item | Where | Saving (est.) | Effort |
|---|---|---|---|---|
| 1 | Route compute after choosing a route (~3 s at 6x): merged graph rebuild, smoother index, findRoute per transition option. Profile first. | WayfindingApp.tsx:193-262, lib/multi-floor-navigation.ts:21, routing/visual-route.ts:104 | up to ~1.5 s first cross-floor route | M |
| 2 | Warm destination floor on cross-floor route choice: renderer.compile, prebuild block geometry, roof atlas, texture decode | WayfindingApp.tsx:243-247, FloorMap.tsx:77-91 | 0.6-0.9 s first switch | M |
| 3 | Batch blocks: one geometry per floor (~110 draws to ~3), selection/theme as attributes, picking by face ranges | FloorMap.tsx:112-131, 234-238 | 2-4 ms/frame | M |
| 4 | Keep floors mounted (hidden) instead of remounting ~45 meshes per switch | FloorMap.tsx:234, WayfindingApp.tsx:407-421 | most of revisit cost | M-L |
| 5 | Roof tier re-plan 400 ms after each switch: plan before showing or at idle | RoofNames.tsx:31-45 | one hitch per switch | S |
| 6 | Merge per-frame hooks (pin bob, roof tier, follow lerp) | RouteEndpointPin.tsx:55, RoofNames.tsx:63, FloorMap.tsx:214-222 | 0.2-0.5 ms/frame | S |
| 7 | frameloop 'always' during playback: invalidate only on change | FloorMap.tsx:264 | 0-0.3 ms/frame | S |
| 8 | 4K: MSAA and DPR 1.25; test off/1 on real GPU | FloorMap.tsx:265 | GPU only, unknown | S |
| 9 | progressBar.value per frame | WayfindingApp.tsx:362-377 | 0.1-0.3 ms/frame | S |
| 10 | Per-frame allocation in playbackPlanPosition | routePlayback.ts | <0.2 ms/frame | S |
| 11 | MeshStandardMaterial to Lambert/baked shade (changes look: needs approval) | FloorMap.tsx:232-233 | GPU only | S |
| 12 | Floor 01 JSON parse 52-58 ms: already prefetched; verify timing | WayfindingApp.tsx:92-126 | only on prefetch miss | S |
| 13 | Risk: 4096x2048 raster quadruples texture upload per switch; measure before adopting | FloorMap.tsx:37-53 | negative if untested | - |

## Measurement plan
Production build, real GPU, CDP CPU throttle 3x, 1920x1080 and 3840x2160 (DPR 1 and 1.5), 5 interleaved runs per arm.
- S1 same-floor playback: main-thread ms/frame (median, p95), distinct frames/s, long tasks.
- S2 cross-floor playback GF to 01.
- S3 first floor switch, S4 revisit: floor change to first frame; long-task sum.
- S5 route choice to route visible (cross-floor).
- S6 draw calls per frame (dev build).
- S7 4K distinct frames/s and screenshot diff.
Pass: S1-S5 at 1/3 of baseline; GF draws <= 5; no visual change without screenshot diff.

## Slices
D1 baseline measurement (needs user go-ahead) -> D2 items 1-2 -> D3 items 3, 6, 7 -> D4 items 4-5 -> D5 item 8.

Scripts: scripts/trace-hotspots.mjs; baseline-trace-window.json.
