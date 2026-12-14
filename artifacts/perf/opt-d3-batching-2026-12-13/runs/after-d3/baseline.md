# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3943/
- Build ID: JJE74hln41GnRi6f69RWw (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| cpu_bins | 7 (6 to 7, n=5) |
| fps_avg | 59.2 (58.8 to 59.3, n=5) |
| frames | 116 (116 to 117, n=5) |
| frames_over_50ms | 0 (0 to 0, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 18.7 (18.5 to 18.7, n=5) |
| longtask_count | 0 (0 to 0, n=5) |
| longtask_max_ms | 0 (0 to 0, n=5) |
| longtask_sum_ms | 0 (0 to 0, n=5) |
| pct_frames_over_33ms | 0.9 (0 to 1.7, n=5) |
| playback_duration_ms | 1950 (1940 to 1957, n=5) |
| script_ms_per_frame | 2.31 (2.03 to 2.64, n=5) |
| script_ms_per_frame_bin_p95 | 2.44 (2.32 to 2.72, n=5) |
| tap_to_route_visible_ms | 750 (721 to 858, n=5) |
| task_ms_per_frame | 5.15 (4.69 to 5.63, n=5) |
| task_ms_per_frame_bin_median | 4.48 (4.03 to 5.41, n=5) |
| task_ms_per_frame_bin_p95 | 5.38 (5.28 to 6.79, n=5) |
| window_ms | 1950 (1940 to 1957, n=5) |
| cold_map_ready_ms (context) | 1478 (1440 to 1492, n=5) |

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3714 (3714 to 3766, n=5) |
| choice_to_route_visible_ms | 474 (472 to 523, n=5) |
| cpu_bins | 22 (22 to 22, n=5) |
| floor_switch_to_first_frame_ms | 335 (325 to 353, n=5) |
| fps_avg | 53.9 (53.2 to 54.3, n=5) |
| frames | 348 (346 to 352, n=5) |
| frames_over_50ms | 5 (4 to 6, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 17.6 (17.4 to 18.4, n=5) |
| longtask_count | 3 (3 to 4, n=5) |
| longtask_max_ms | 269 (264 to 315, n=5) |
| longtask_sum_ms | 503 (488 to 636, n=5) |
| pct_frames_over_33ms | 2.3 (2 to 2.9, n=5) |
| playback_duration_ms | 6023 (6010 to 6025, n=5) |
| route_visible_rel_ms | 474 (472 to 523, n=5) |
| script_ms_per_frame | 3.46 (3.41 to 4.21, n=5) |
| script_ms_per_frame_bin_p95 | 6.71 (6.29 to 10.79, n=5) |
| switch_rel_ms | 3714 (3714 to 3766, n=5) |
| task_ms_per_frame | 6.75 (6.43 to 7.63, n=5) |
| task_ms_per_frame_bin_median | 4.27 (3.84 to 4.42, n=5) |
| task_ms_per_frame_bin_p95 | 15.42 (14.8 to 17.34, n=5) |
| window_ms | 6476 (6457 to 6525, n=5) |
| cold_map_ready_ms (context) | 1478 (1460 to 1529, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 463 (323 to 523, n=5) |
| first.longtask_count_pm1s | 7 (6 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 842 (738 to 896, n=5) |
| revisit.floor_change_to_first_frame_ms | 65 (52 to 66, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1521 (1503 to 1570, n=5) |

## S7 same-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| select_longtask_count | 5 (4 to 5, n=5) |
| select_longtask_max_ms | 406 (397 to 474, n=5) |
| tap_to_route_visible_ms | 195 (189 to 240, n=5) |
| cold_map_ready_ms (context) | 1495 (1457 to 1576, n=5) |

## S8 cross-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_route_visible_ms | 318 (297 to 322, n=5) |
| go_to_dialog_ms | 195 (190 to 208, n=5) |
| select_longtask_count | 7 (6 to 7, n=5) |
| select_longtask_max_ms | 202 (194 to 211, n=5) |
| tap_to_route_visible_ms | 513 (492 to 531, n=5) |
| cold_map_ready_ms (context) | 1488 (1403 to 1520, n=5) |

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

