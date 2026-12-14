# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3946/
- Build ID: S0XkMPsqv6txwhawyuJvv (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| cpu_bins | 6 (6 to 6, n=5) |
| fps_avg | 59.6 (59.1 to 59.9, n=5) |
| frames | 116 (115 to 117, n=5) |
| frames_over_50ms | 0 (0 to 1, n=5) |
| interval_p50_ms | 16.7 (16.6 to 16.7, n=5) |
| interval_p95_ms | 19.1 (18.5 to 21.9, n=5) |
| longtask_count | 0 (0 to 0, n=5) |
| longtask_max_ms | 0 (0 to 0, n=5) |
| longtask_sum_ms | 0 (0 to 0, n=5) |
| pct_frames_over_33ms | 0.9 (0.9 to 1.7, n=5) |
| playback_duration_ms | 1931 (1927 to 1940, n=5) |
| script_ms_per_frame | 2.2 (1.83 to 3.1, n=5) |
| script_ms_per_frame_bin_p95 | 2.14 (2.03 to 2.31, n=5) |
| tap_to_route_visible_ms | 834 (817 to 903, n=5) |
| task_ms_per_frame | 4.6 (4.15 to 5.86, n=5) |
| task_ms_per_frame_bin_median | 4.45 (4.1 to 4.87, n=5) |
| task_ms_per_frame_bin_p95 | 4.7 (4.43 to 5.23, n=5) |
| window_ms | 1931 (1927 to 1940, n=5) |
| cold_map_ready_ms (context) | 1467 (1405 to 1553, n=5) |

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3712 (3696 to 3749, n=5) |
| choice_to_route_visible_ms | 456 (445 to 492, n=5) |
| cpu_bins | 22 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 150 (145 to 153, n=5) |
| fps_avg | 55.8 (55 to 56, n=5) |
| frames | 360 (358 to 361, n=5) |
| frames_over_50ms | 5 (4 to 5, n=5) |
| interval_p50_ms | 16.7 (16.6 to 16.7, n=5) |
| interval_p95_ms | 18.1 (17.7 to 20.1, n=5) |
| longtask_count | 2 (1 to 3, n=5) |
| longtask_max_ms | 271 (259 to 308, n=5) |
| longtask_sum_ms | 333 (265 to 437, n=5) |
| pct_frames_over_33ms | 2.5 (2.2 to 2.8, n=5) |
| playback_duration_ms | 6020 (6010 to 6024, n=5) |
| route_visible_rel_ms | 456 (445 to 492, n=5) |
| script_ms_per_frame | 3.7 (3.45 to 3.97, n=5) |
| script_ms_per_frame_bin_p95 | 7.72 (6.92 to 8.95, n=5) |
| switch_rel_ms | 3712 (3696 to 3749, n=5) |
| task_ms_per_frame | 6.58 (6.15 to 6.77, n=5) |
| task_ms_per_frame_bin_median | 4.43 (4.12 to 4.61, n=5) |
| task_ms_per_frame_bin_p95 | 11.7 (11.12 to 12.36, n=5) |
| window_ms | 6462 (6439 to 6496, n=5) |
| cold_map_ready_ms (context) | 1547 (1466 to 1581, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 397 (366 to 482, n=5) |
| first.longtask_count_pm1s | 6 (6 to 6, n=5) |
| first.longtask_sum_pm1s_ms | 763 (735 to 898, n=5) |
| revisit.floor_change_to_first_frame_ms | 52 (51 to 66, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1580 (1517 to 1620, n=5) |

## S7 same-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| select_longtask_count | 2 (2 to 2, n=5) |
| select_longtask_max_ms | 73 (67 to 85, n=5) |
| tap_to_route_visible_ms | 177 (158 to 207, n=5) |
| cold_map_ready_ms (context) | 1524 (1427 to 1819, n=5) |

## S8 cross-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_route_visible_ms | 273 (246 to 281, n=5) |
| go_to_dialog_ms | 141 (122 to 144, n=5) |
| select_longtask_count | 2 (2 to 2, n=5) |
| select_longtask_max_ms | 154 (84 to 193, n=5) |
| tap_to_route_visible_ms | 414 (386 to 425, n=5) |
| cold_map_ready_ms (context) | 1537 (1497 to 1568, n=5) |

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

