# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3950/
- Build ID: y0HsYfkAUnO_zpsrbcCiF (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3690 (3657 to 3717, n=5) |
| choice_to_route_visible_ms | 442 (416 to 477, n=5) |
| cpu_bins | 22 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 112 (108 to 118, n=5) |
| fps_avg | 53 (51.9 to 53.2, n=5) |
| frames | 341 (337 to 342, n=5) |
| frames_over_50ms | 6 (4 to 7, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 18.6 (17.7 to 21.7, n=5) |
| longtask_count | 1 (1 to 2, n=5) |
| longtask_max_ms | 262 (256 to 306, n=5) |
| longtask_sum_ms | 262 (256 to 385, n=5) |
| pct_frames_over_33ms | 2.9 (2.6 to 3.6, n=5) |
| playback_duration_ms | 6018 (6002 to 6020, n=5) |
| route_visible_rel_ms | 442 (416 to 477, n=5) |
| script_ms_per_frame | 3.47 (3.05 to 4.09, n=5) |
| script_ms_per_frame_bin_p95 | 9.58 (6.46 to 12.09, n=5) |
| switch_rel_ms | 3690 (3657 to 3717, n=5) |
| task_ms_per_frame | 6.69 (5.98 to 7.31, n=5) |
| task_ms_per_frame_bin_median | 5.21 (4.68 to 5.3, n=5) |
| task_ms_per_frame_bin_p95 | 14.9 (9.82 to 15.96, n=5) |
| window_ms | 6432 (6427 to 6483, n=5) |
| cold_map_ready_ms (context) | 1538 (1473 to 1568, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 432 (411 to 501, n=5) |
| first.longtask_count_pm1s | 6 (6 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 780 (721 to 879, n=5) |
| revisit.floor_change_to_first_frame_ms | 66 (49 to 67, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1505 (1434 to 1577, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

