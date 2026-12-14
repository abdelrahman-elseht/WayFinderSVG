# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3945/
- Build ID: lLsNFwItT1esBqT1mtUcz (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| cpu_bins | 6 (6 to 6, n=5) |
| fps_avg | 58.9 (58.3 to 59.4, n=5) |
| frames | 115 (115 to 116, n=5) |
| frames_over_50ms | 0 (0 to 1, n=5) |
| interval_p50_ms | 16.7 (16.6 to 16.7, n=5) |
| interval_p95_ms | 18.5 (18.3 to 20.7, n=5) |
| longtask_count | 0 (0 to 0, n=5) |
| longtask_max_ms | 0 (0 to 0, n=5) |
| longtask_sum_ms | 0 (0 to 0, n=5) |
| pct_frames_over_33ms | 0.9 (0.9 to 1.8, n=5) |
| playback_duration_ms | 1937 (1935 to 1954, n=5) |
| script_ms_per_frame | 1.86 (1.8 to 2.11, n=5) |
| script_ms_per_frame_bin_p95 | 2.04 (1.96 to 2.41, n=5) |
| tap_to_route_visible_ms | 962 (846 to 982, n=5) |
| task_ms_per_frame | 4.29 (4.11 to 4.78, n=5) |
| task_ms_per_frame_bin_median | 4.22 (4 to 4.68, n=5) |
| task_ms_per_frame_bin_p95 | 4.63 (4.47 to 5.34, n=5) |
| window_ms | 1937 (1935 to 1954, n=5) |
| cold_map_ready_ms (context) | 1459 (1390 to 1502, n=5) |

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3714 (3679 to 3765, n=5) |
| choice_to_route_visible_ms | 477 (435 to 501, n=5) |
| cpu_bins | 22 (22 to 22, n=5) |
| floor_switch_to_first_frame_ms | 331 (318 to 349, n=5) |
| fps_avg | 53.9 (53.1 to 54.2, n=5) |
| frames | 349 (347 to 350, n=5) |
| frames_over_50ms | 6 (6 to 6, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 17.7 (17.6 to 19.7, n=5) |
| longtask_count | 3 (3 to 4, n=5) |
| longtask_max_ms | 266 (258 to 309, n=5) |
| longtask_sum_ms | 497 (476 to 600, n=5) |
| pct_frames_over_33ms | 2.9 (2.3 to 3.8, n=5) |
| playback_duration_ms | 6018 (6013 to 6024, n=5) |
| route_visible_rel_ms | 477 (435 to 501, n=5) |
| script_ms_per_frame | 3.62 (3.37 to 4.17, n=5) |
| script_ms_per_frame_bin_p95 | 8.17 (6.56 to 11.78, n=5) |
| switch_rel_ms | 3714 (3679 to 3765, n=5) |
| task_ms_per_frame | 6.69 (6.41 to 7.41, n=5) |
| task_ms_per_frame_bin_median | 4.05 (3.98 to 4.29, n=5) |
| task_ms_per_frame_bin_p95 | 15.52 (14.59 to 19.76, n=5) |
| window_ms | 6480 (6425 to 6523, n=5) |
| cold_map_ready_ms (context) | 1475 (1443 to 1569, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 394 (374 to 471, n=5) |
| first.longtask_count_pm1s | 6 (5 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 775 (682 to 899, n=5) |
| revisit.floor_change_to_first_frame_ms | 53 (50 to 60, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1567 (1393 to 1575, n=5) |

## S7 same-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| select_longtask_count | 3 (3 to 3, n=5) |
| select_longtask_max_ms | 147 (136 to 162, n=5) |
| tap_to_route_visible_ms | 238 (192 to 242, n=5) |
| cold_map_ready_ms (context) | 1543 (1464 to 1561, n=5) |

## S8 cross-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_route_visible_ms | 295 (286 to 329, n=5) |
| go_to_dialog_ms | 124 (123 to 140, n=5) |
| select_longtask_count | 2 (1 to 2, n=5) |
| select_longtask_max_ms | 108 (78 to 123, n=5) |
| tap_to_route_visible_ms | 423 (410 to 456, n=5) |
| cold_map_ready_ms (context) | 1503 (1390 to 1533, n=5) |

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

