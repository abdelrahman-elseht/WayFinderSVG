# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3951/
- Build ID: dZ4a_bgdNcTO7XSqXOnEM (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3714 (3642 to 3755, n=5) |
| choice_to_route_visible_ms | 432 (363 to 477, n=5) |
| cpu_bins | 22 (22 to 22, n=5) |
| floor_switch_to_first_frame_ms | 83 (80 to 88, n=5) |
| fps_avg | 52.8 (52.4 to 53.1, n=5) |
| frames | 341 (338 to 343, n=5) |
| frames_over_50ms | 6 (5 to 7, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 18.3 (17.7 to 20, n=5) |
| longtask_count | 2 (1 to 2, n=5) |
| longtask_max_ms | 261 (249 to 287, n=5) |
| longtask_sum_ms | 314 (249 to 338, n=5) |
| pct_frames_over_33ms | 2.9 (2.3 to 3.5, n=5) |
| playback_duration_ms | 6031 (6017 to 6045, n=5) |
| route_visible_rel_ms | 432 (363 to 477, n=5) |
| script_ms_per_frame | 3.11 (2.68 to 3.56, n=5) |
| script_ms_per_frame_bin_p95 | 8.16 (7.71 to 9.49, n=5) |
| switch_rel_ms | 3714 (3642 to 3755, n=5) |
| task_ms_per_frame | 5.94 (5.44 to 6.62, n=5) |
| task_ms_per_frame_bin_median | 4.6 (4.37 to 5.1, n=5) |
| task_ms_per_frame_bin_p95 | 13.08 (12.07 to 15.58, n=5) |
| window_ms | 6459 (6370 to 6486, n=5) |
| cold_map_ready_ms (context) | 1407 (1380 to 1430, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 372 (331 to 501, n=5) |
| first.longtask_count_pm1s | 6 (6 to 8, n=5) |
| first.longtask_sum_pm1s_ms | 774 (708 to 812, n=5) |
| revisit.floor_change_to_first_frame_ms | 50 (49 to 68, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1432 (1360 to 1481, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

