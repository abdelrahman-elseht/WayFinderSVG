# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3950/
- Build ID: y0HsYfkAUnO_zpsrbcCiF (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| cpu_bins | 6 (6 to 7, n=5) |
| fps_avg | 59.8 (59.8 to 59.8, n=5) |
| frames | 117 (117 to 118, n=5) |
| frames_over_50ms | 0 (0 to 0, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 18.7 (18.5 to 18.8, n=5) |
| longtask_count | 0 (0 to 0, n=5) |
| longtask_max_ms | 0 (0 to 0, n=5) |
| longtask_sum_ms | 0 (0 to 0, n=5) |
| pct_frames_over_33ms | 0 (0 to 0, n=5) |
| playback_duration_ms | 1940 (1938 to 1956, n=5) |
| script_ms_per_frame | 2.24 (2.02 to 2.3, n=5) |
| script_ms_per_frame_bin_p95 | 2.48 (2.27 to 2.58, n=5) |
| tap_to_route_visible_ms | 669 (651 to 725, n=5) |
| task_ms_per_frame | 5.95 (5.41 to 6.08, n=5) |
| task_ms_per_frame_bin_median | 5.83 (5.37 to 6.08, n=5) |
| task_ms_per_frame_bin_p95 | 6.38 (6.03 to 6.57, n=5) |
| window_ms | 1940 (1938 to 1956, n=5) |
| cold_map_ready_ms (context) | 1504 (1381 to 1525, n=5) |

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3676 (3657 to 3683, n=5) |
| choice_to_route_visible_ms | 433 (416 to 440, n=5) |
| cpu_bins | 23 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 107 (99 to 120, n=5) |
| fps_avg | 52.9 (52.6 to 53.2, n=5) |
| frames | 342 (340 to 342, n=5) |
| frames_over_50ms | 6 (5 to 6, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 19 (17.7 to 21.5, n=5) |
| longtask_count | 1 (1 to 1, n=5) |
| longtask_max_ms | 270 (257 to 283, n=5) |
| longtask_sum_ms | 270 (257 to 283, n=5) |
| pct_frames_over_33ms | 2.7 (2.6 to 2.9, n=5) |
| playback_duration_ms | 6028 (6017 to 6031, n=5) |
| route_visible_rel_ms | 433 (416 to 440, n=5) |
| script_ms_per_frame | 3.35 (3.16 to 3.38, n=5) |
| script_ms_per_frame_bin_p95 | 7.64 (7.07 to 8.9, n=5) |
| switch_rel_ms | 3676 (3657 to 3683, n=5) |
| task_ms_per_frame | 6.33 (6.1 to 6.59, n=5) |
| task_ms_per_frame_bin_median | 4.88 (4.8 to 5.21, n=5) |
| task_ms_per_frame_bin_p95 | 12.07 (10.59 to 14.42, n=5) |
| window_ms | 6442 (6431 to 6453, n=5) |
| cold_map_ready_ms (context) | 1528 (1478 to 1547, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 448 (349 to 484, n=5) |
| first.longtask_count_pm1s | 7 (6 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 846 (822 to 884, n=5) |
| revisit.floor_change_to_first_frame_ms | 66 (51 to 67, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1476 (1459 to 1526, n=5) |

## S7 same-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| select_longtask_count | 0 (0 to 0, n=5) |
| select_longtask_max_ms | 0 (0 to 0, n=5) |
| tap_to_route_visible_ms | 165 (161 to 181, n=5) |
| cold_map_ready_ms (context) | 1500 (1453 to 1583, n=5) |

## S8 cross-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_route_visible_ms | 191 (177 to 198, n=5) |
| dialog_longtask_count | 0 (0 to 0, n=5) |
| dialog_longtask_max_ms | 0 (0 to 0, n=5) |
| go_to_dialog_ms | 91 (83 to 96, n=5) |
| select_longtask_count | 0 (0 to 0, n=5) |
| select_longtask_max_ms | 0 (0 to 0, n=5) |
| tap_to_route_visible_ms | 283 (260 to 290, n=5) |
| cold_map_ready_ms (context) | 1500 (1444 to 1539, n=5) |

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

