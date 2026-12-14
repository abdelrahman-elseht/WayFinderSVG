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
| fps_avg | 59 (58.7 to 59.4, n=5) |
| frames | 116 (115 to 116, n=5) |
| frames_over_50ms | 0 (0 to 1, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 18.5 (18.4 to 18.8, n=5) |
| longtask_count | 0 (0 to 0, n=5) |
| longtask_max_ms | 0 (0 to 0, n=5) |
| longtask_sum_ms | 0 (0 to 0, n=5) |
| pct_frames_over_33ms | 0.9 (0 to 0.9, n=5) |
| playback_duration_ms | 1937 (1932 to 1958, n=5) |
| script_ms_per_frame | 2.02 (1.76 to 2.06, n=5) |
| script_ms_per_frame_bin_p95 | 2.16 (2.03 to 2.32, n=5) |
| tap_to_route_visible_ms | 864 (844 to 973, n=5) |
| task_ms_per_frame | 4.65 (4.13 to 4.83, n=5) |
| task_ms_per_frame_bin_median | 4.6 (4.16 to 4.7, n=5) |
| task_ms_per_frame_bin_p95 | 4.87 (4.69 to 5.75, n=5) |
| window_ms | 1937 (1932 to 1958, n=5) |
| cold_map_ready_ms (context) | 1437 (1408 to 1482, n=5) |

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3715 (3698 to 3775, n=5) |
| choice_to_route_visible_ms | 467 (459 to 526, n=5) |
| cpu_bins | 22 (22 to 22, n=5) |
| floor_switch_to_first_frame_ms | 330 (322 to 349, n=5) |
| fps_avg | 53.5 (52.8 to 54.2, n=5) |
| frames | 347 (345 to 350, n=5) |
| frames_over_50ms | 6 (6 to 6, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 18 (17.6 to 18.3, n=5) |
| longtask_count | 3 (3 to 4, n=5) |
| longtask_max_ms | 268 (260 to 312, n=5) |
| longtask_sum_ms | 503 (484 to 622, n=5) |
| pct_frames_over_33ms | 2.9 (2 to 3.2, n=5) |
| playback_duration_ms | 6023 (6017 to 6028, n=5) |
| route_visible_rel_ms | 467 (459 to 526, n=5) |
| script_ms_per_frame | 3.87 (3.29 to 4.11, n=5) |
| script_ms_per_frame_bin_p95 | 10.13 (7.12 to 11.49, n=5) |
| switch_rel_ms | 3715 (3698 to 3775, n=5) |
| task_ms_per_frame | 6.97 (6.3 to 7.31, n=5) |
| task_ms_per_frame_bin_median | 4.1 (3.85 to 4.25, n=5) |
| task_ms_per_frame_bin_p95 | 15.24 (13.94 to 18.8, n=5) |
| window_ms | 6470 (6460 to 6521, n=5) |
| cold_map_ready_ms (context) | 1506 (1497 to 1538, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 414 (337 to 427, n=5) |
| first.longtask_count_pm1s | 6 (5 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 803 (660 to 889, n=5) |
| revisit.floor_change_to_first_frame_ms | 53 (50 to 65, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1517 (1480 to 1550, n=5) |

## S7 same-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| select_longtask_count | 3 (3 to 3, n=5) |
| select_longtask_max_ms | 151 (143 to 213, n=5) |
| tap_to_route_visible_ms | 229 (194 to 260, n=5) |
| cold_map_ready_ms (context) | 1489 (1389 to 1512, n=5) |

## S8 cross-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_route_visible_ms | 306 (295 to 332, n=5) |
| go_to_dialog_ms | 139 (127 to 157, n=5) |
| select_longtask_count | 1 (0 to 2, n=5) |
| select_longtask_max_ms | 55 (0 to 75, n=5) |
| tap_to_route_visible_ms | 446 (422 to 471, n=5) |
| cold_map_ready_ms (context) | 1530 (1506 to 1562, n=5) |

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

