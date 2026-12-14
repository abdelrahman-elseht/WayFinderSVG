# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3940/
- Build ID: h70-hai97CKF6fdEJSULy (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| cpu_bins | 7 (7 to 7, n=5) |
| fps_avg | 58.3 (57.9 to 58.5, n=5) |
| frames | 117 (115 to 117, n=5) |
| frames_over_50ms | 1 (1 to 2, n=5) |
| interval_p50_ms | 16.7 (16.6 to 16.7, n=5) |
| interval_p95_ms | 18.5 (18.5 to 19.3, n=5) |
| longtask_count | 1 (1 to 1, n=5) |
| longtask_max_ms | 52 (50 to 53, n=5) |
| longtask_sum_ms | 52 (50 to 53, n=5) |
| pct_frames_over_33ms | 2.6 (1.8 to 2.6, n=5) |
| playback_duration_ms | 1983 (1954 to 2004, n=5) |
| script_ms_per_frame | 2.74 (2.69 to 3.18, n=5) |
| script_ms_per_frame_bin_p95 | 2.68 (2.56 to 3.74, n=5) |
| tap_to_route_visible_ms | 1228 (1190 to 1281, n=5) |
| task_ms_per_frame | 5.22 (5.12 to 6.04, n=5) |
| task_ms_per_frame_bin_median | 4.82 (4.59 to 5.8, n=5) |
| task_ms_per_frame_bin_p95 | 5.69 (5.2 to 7.35, n=5) |
| window_ms | 1983 (1954 to 2004, n=5) |
| cold_map_ready_ms (context) | 3010 (2977 to 3236, n=5) |

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3877 (3848 to 3909, n=5) |
| choice_to_route_visible_ms | 659 (623 to 687, n=5) |
| cpu_bins | 22 (21 to 22, n=5) |
| floor_switch_to_first_frame_ms | 441 (397 to 447, n=5) |
| fps_avg | 51.1 (50.8 to 52.1, n=5) |
| frames | 340 (338 to 344, n=5) |
| frames_over_50ms | 7 (7 to 8, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 17.7 (17.6 to 18.6, n=5) |
| longtask_count | 5 (5 to 5, n=5) |
| longtask_max_ms | 444 (418 to 465, n=5) |
| longtask_sum_ms | 842 (790 to 872, n=5) |
| pct_frames_over_33ms | 2.9 (2.7 to 3.3, n=5) |
| playback_duration_ms | 6024 (6013 to 6028, n=5) |
| script_ms_per_frame | 4.88 (4.36 to 4.95, n=5) |
| script_ms_per_frame_bin_p95 | 7.69 (7.02 to 16.91, n=5) |
| task_ms_per_frame | 8.18 (7.35 to 8.38, n=5) |
| task_ms_per_frame_bin_median | 5.11 (4.82 to 5.36, n=5) |
| task_ms_per_frame_bin_p95 | 22.05 (16.28 to 23.87, n=5) |
| window_ms | 6638 (6593 to 6669, n=5) |
| cold_map_ready_ms (context) | 3058 (2921 to 3175, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 1164 (1141 to 1220, n=5) |
| first.longtask_count_pm1s | 5 (5 to 6, n=5) |
| first.longtask_sum_pm1s_ms | 790 (689 to 823, n=5) |
| revisit.floor_change_to_first_frame_ms | 103 (94 to 108, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 3207 (2949 to 3264, n=5) |

## S1 same-floor GF playback (3840x2160 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| cpu_bins | 7 (7 to 7, n=5) |
| fps_avg | 58.6 (58.2 to 59, n=5) |
| frames | 116 (115 to 116, n=5) |
| frames_over_50ms | 1 (1 to 1, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 18.6 (18.6 to 19.3, n=5) |
| longtask_count | 1 (1 to 1, n=5) |
| longtask_max_ms | 52 (52 to 53, n=5) |
| longtask_sum_ms | 52 (52 to 53, n=5) |
| pct_frames_over_33ms | 1.7 (1.7 to 1.8, n=5) |
| playback_duration_ms | 1958 (1950 to 1962, n=5) |
| script_ms_per_frame | 3.17 (3.11 to 3.21, n=5) |
| script_ms_per_frame_bin_p95 | 3.35 (2.95 to 3.52, n=5) |
| tap_to_route_visible_ms | 1257 (1227 to 1282, n=5) |
| task_ms_per_frame | 5.77 (5.74 to 5.88, n=5) |
| task_ms_per_frame_bin_median | 5.48 (5.29 to 5.63, n=5) |
| task_ms_per_frame_bin_p95 | 6.08 (5.67 to 6.51, n=5) |
| window_ms | 1958 (1950 to 1962, n=5) |
| cold_map_ready_ms (context) | 3104 (3029 to 3385, n=5) |

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3867 (3847 to 3899, n=5) |
| choice_to_route_visible_ms | 592 (570 to 623, n=5) |
| cpu_bins | 21 (21 to 22, n=5) |
| floor_switch_to_first_frame_ms | 424 (403 to 433, n=5) |
| fps_avg | 51 (50.4 to 51.2, n=5) |
| frames | 336 (334 to 337, n=5) |
| frames_over_50ms | 8 (7 to 8, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 17.5 (17.3 to 17.9, n=5) |
| longtask_count | 5 (5 to 5, n=5) |
| longtask_max_ms | 435 (416 to 464, n=5) |
| longtask_sum_ms | 816 (810 to 858, n=5) |
| pct_frames_over_33ms | 2.7 (2.7 to 2.7, n=5) |
| playback_duration_ms | 5890 (5868 to 5919, n=5) |
| script_ms_per_frame | 4.71 (4.59 to 5.15, n=5) |
| script_ms_per_frame_bin_p95 | 18.65 (11.25 to 19.3, n=5) |
| task_ms_per_frame | 7.72 (7.61 to 8.43, n=5) |
| task_ms_per_frame_bin_median | 4.79 (4.65 to 5.07, n=5) |
| task_ms_per_frame_bin_p95 | 23.22 (20.51 to 24.36, n=5) |
| window_ms | 6575 (6571 to 6625, n=5) |
| cold_map_ready_ms (context) | 3077 (2969 to 3100, n=5) |


## S6 draw calls per frame (dev build, 1920x1080)

Source: s6-draw-calls.json (`window.__roofNames.drawCalls()`; the hook is disabled in production builds). Scene-graph counts, one measurement each.

| Floor | draw calls per frame | roof text draw calls | textures | geometries |
|---|---:|---:|---:|---:|
| GF | 107 | 1 | 2 | 55 |
| 01 | 105 | 1 | 3 | 106 |

## Not measured or caveats

- Real GPU confirmed: NVIDIA GeForce GTX 1660 Ti, Direct3D 11 (ANGLE). Not SwiftShader.
- No monitor is 4K. The 3840x2160 runs use a 3840x2160 emulated viewport in a 3840x2200 window on a 2560x1440 display at (1080,0), so the window extends past the screen edge. Frame timing at 4K is therefore not from a fully visible window.
- Cold page S3/S4 and profile runs are single-pass for profiles only; profiles are not part of medians.
- Screen video (gdigrab at 60 fps) was not recorded; no distinct-frame count was made. Frame intervals come from in-page requestAnimationFrame timestamps and are not a substitute for a screen recording.
- S5 (route choice to route visible, cross-floor) is reported from the S2 runs (choice_to_route_visible_ms), as the first cross-floor route on a fresh page.
- S2 is GF (default start) to a room on floor 01, lift chosen. The playback window runs from the choice to playback completion.
- Playback on GF is about 2 s (S1). Per-second bins from the baseline script were changed to 250 ms CDP sampling, so per-bin figures are over 7 to 22 bins.
- task_ms_per_frame is CDP TaskDuration over frames. ScriptDuration is reported separately, not added, because TaskDuration already includes script time.
- Build: `npm run build` with NEXT_DIST_DIR=.next-perf-3x ran the prebuild pipeline prepare step, which changed master.svg, apps/web/lib/map-raster-manifest.json and apps/web/next-env.d.ts. master.svg was restored to sha 2f4336...; the manifest and next-env.d.ts were restored from backup. The manifest's B03/01 inputSha256 differs in the build output (d03edea5... vs HEAD b2cb...) with revision unchanged; the served file is the HEAD version. Hashes: post-build-hashes.txt.
- Unmeasured: the dev build for S6 is a different build mode; the draw count is a scene property, not a timing.
