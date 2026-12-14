# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3945/
- Build ID: xSPU1i7zxwW70CtJsLj89 (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| cpu_bins | 6 (6 to 7, n=5) |
| fps_avg | 59.3 (56.8 to 60, n=5) |
| frames | 118 (114 to 118, n=5) |
| frames_over_50ms | 0 (0 to 1, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 18.8 (18.5 to 32.8, n=5) |
| longtask_count | 0 (0 to 1, n=5) |
| longtask_max_ms | 0 (0 to 83, n=5) |
| longtask_sum_ms | 0 (0 to 83, n=5) |
| pct_frames_over_33ms | 0.9 (0 to 5.3, n=5) |
| playback_duration_ms | 1956 (1949 to 1990, n=5) |
| script_ms_per_frame | 2.09 (1.79 to 6.52, n=5) |
| script_ms_per_frame_bin_p95 | 2.39 (2 to 12.12, n=5) |
| tap_to_route_visible_ms | 972 (816 to 3133, n=5) |
| task_ms_per_frame | 4.74 (4.22 to 9.74, n=5) |
| task_ms_per_frame_bin_median | 4.73 (4.21 to 5.26, n=5) |
| task_ms_per_frame_bin_p95 | 5.13 (4.59 to 17.2, n=5) |
| window_ms | 1956 (1949 to 1990, n=5) |
| cold_map_ready_ms (context) | 1530 (1406 to 5240, n=5) |

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3698 (3693 to 3765, n=5) |
| choice_to_route_visible_ms | 459 (450 to 518, n=5) |
| cpu_bins | 22 (22 to 22, n=5) |
| floor_switch_to_first_frame_ms | 324 (315 to 341, n=5) |
| fps_avg | 54.5 (53.1 to 54.7, n=5) |
| frames | 352 (348 to 353, n=5) |
| frames_over_50ms | 5 (5 to 6, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 17.6 (17.3 to 18.8, n=5) |
| longtask_count | 3 (3 to 4, n=5) |
| longtask_max_ms | 260 (254 to 328, n=5) |
| longtask_sum_ms | 485 (467 to 620, n=5) |
| pct_frames_over_33ms | 2.3 (2 to 2.6, n=5) |
| playback_duration_ms | 6022 (6016 to 6032, n=5) |
| route_visible_rel_ms | 459 (450 to 518, n=5) |
| script_ms_per_frame | 3.52 (3.32 to 4.05, n=5) |
| script_ms_per_frame_bin_p95 | 6.82 (6.42 to 10.92, n=5) |
| switch_rel_ms | 3698 (3693 to 3765, n=5) |
| task_ms_per_frame | 6.54 (6.31 to 7.14, n=5) |
| task_ms_per_frame_bin_median | 4 (3.78 to 4.14, n=5) |
| task_ms_per_frame_bin_p95 | 14.81 (13.5 to 15.96, n=5) |
| window_ms | 6459 (6444 to 6533, n=5) |
| cold_map_ready_ms (context) | 1484 (1439 to 1530, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 500 (339 to 523, n=5) |
| first.longtask_count_pm1s | 6 (5 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 750 (719 to 850, n=5) |
| revisit.floor_change_to_first_frame_ms | 54 (49 to 66, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1528 (1437 to 1609, n=5) |

## S7 same-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| select_longtask_count | 3 (3 to 3, n=5) |
| select_longtask_max_ms | 143 (137 to 160, n=5) |
| tap_to_route_visible_ms | 229 (207 to 239, n=5) |
| cold_map_ready_ms (context) | 1516 (1410 to 1591, n=5) |

## S8 cross-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_route_visible_ms | 312 (292 to 319, n=5) |
| go_to_dialog_ms | 140 (121 to 141, n=5) |
| select_longtask_count | 2 (2 to 2, n=5) |
| select_longtask_max_ms | 108 (83 to 112, n=5) |
| tap_to_route_visible_ms | 454 (415 to 459, n=5) |
| cold_map_ready_ms (context) | 1574 (1480 to 1602, n=5) |

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

