# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3943/
- Build ID: JJE74hln41GnRi6f69RWw (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3464 (3448 to 3470, n=5) |
| choice_to_route_visible_ms | 210 (195 to 223, n=5) |
| cpu_bins | 22 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 337 (320 to 353, n=5) |
| fps_avg | 56 (55.8 to 56.4, n=5) |
| frames | 349 (348 to 351, n=5) |
| frames_over_50ms | 4 (3 to 5, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 17.6 (17.3 to 17.8, n=5) |
| longtask_count | 3 (3 to 3, n=5) |
| longtask_max_ms | 150 (139 to 164, n=5) |
| longtask_sum_ms | 289 (275 to 301, n=5) |
| pct_frames_over_33ms | 2 (1.7 to 2, n=5) |
| playback_duration_ms | 6018 (6014 to 6026, n=5) |
| route_visible_rel_ms | 210 (195 to 223, n=5) |
| script_ms_per_frame | 2.76 (2.4 to 2.85, n=5) |
| script_ms_per_frame_bin_p95 | 6.15 (3.85 to 6.69, n=5) |
| switch_rel_ms | 3464 (3448 to 3470, n=5) |
| task_ms_per_frame | 6 (5.2 to 6.07, n=5) |
| task_ms_per_frame_bin_median | 4.19 (3.66 to 4.42, n=5) |
| task_ms_per_frame_bin_p95 | 10.18 (8.75 to 12.06, n=5) |
| window_ms | 6215 (6206 to 6228, n=5) |
| cold_map_ready_ms (context) | 1471 (1468 to 1521, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 98 (98 to 104, n=5) |
| first.longtask_count_pm1s | 0 (0 to 0, n=5) |
| first.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| revisit.floor_change_to_first_frame_ms | 54 (50 to 67, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1485 (1390 to 1517, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

