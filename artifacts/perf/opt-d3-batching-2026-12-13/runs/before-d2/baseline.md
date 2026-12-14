# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3942/
- Build ID: 2Ohahzb1B1iZKLi5d_Q0F (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| cpu_bins | 6 (6 to 6, n=5) |
| fps_avg | 59.9 (59.9 to 59.9, n=5) |
| frames | 118 (117 to 118, n=5) |
| frames_over_50ms | 0 (0 to 0, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 18.5 (18.4 to 18.7, n=5) |
| longtask_count | 0 (0 to 0, n=5) |
| longtask_max_ms | 0 (0 to 0, n=5) |
| longtask_sum_ms | 0 (0 to 0, n=5) |
| pct_frames_over_33ms | 0 (0 to 0.9, n=5) |
| playback_duration_ms | 1954 (1938 to 1954, n=5) |
| script_ms_per_frame | 2.32 (2.2 to 3.78, n=5) |
| script_ms_per_frame_bin_p95 | 2.67 (2.45 to 3.08, n=5) |
| tap_to_route_visible_ms | 783 (766 to 929, n=5) |
| task_ms_per_frame | 4.76 (4.71 to 6.53, n=5) |
| task_ms_per_frame_bin_median | 4.73 (4.55 to 5.35, n=5) |
| task_ms_per_frame_bin_p95 | 5.38 (5.07 to 6.22, n=5) |
| window_ms | 1954 (1938 to 1954, n=5) |
| cold_map_ready_ms (context) | 1486 (1444 to 1533, n=5) |

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3737 (3689 to 3761, n=5) |
| choice_to_route_visible_ms | 499 (446 to 518, n=5) |
| cpu_bins | 22 (21 to 22, n=5) |
| floor_switch_to_first_frame_ms | 381 (360 to 401, n=5) |
| fps_avg | 53.9 (53 to 54.4, n=5) |
| frames | 348 (345 to 352, n=5) |
| frames_over_50ms | 6 (5 to 7, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 17.7 (17.3 to 17.9, n=5) |
| longtask_count | 3 (3 to 4, n=5) |
| longtask_max_ms | 300 (259 to 307, n=5) |
| longtask_sum_ms | 504 (466 to 586, n=5) |
| pct_frames_over_33ms | 2 (1.7 to 2.3, n=5) |
| playback_duration_ms | 6018 (6014 to 6025, n=5) |
| route_visible_rel_ms | 499 (446 to 518, n=5) |
| script_ms_per_frame | 4.26 (4.05 to 4.42, n=5) |
| script_ms_per_frame_bin_p95 | 6.38 (4.8 to 14.78, n=5) |
| switch_rel_ms | 3737 (3689 to 3761, n=5) |
| task_ms_per_frame | 7.47 (7.06 to 7.64, n=5) |
| task_ms_per_frame_bin_median | 4.83 (4.71 to 5.35, n=5) |
| task_ms_per_frame_bin_p95 | 18.92 (17.42 to 20.07, n=5) |
| window_ms | 6496 (6439 to 6508, n=5) |
| cold_map_ready_ms (context) | 1527 (1493 to 1590, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 474 (452 to 552, n=5) |
| first.longtask_count_pm1s | 6 (6 to 6, n=5) |
| first.longtask_sum_pm1s_ms | 817 (799 to 868, n=5) |
| revisit.floor_change_to_first_frame_ms | 101 (99 to 117, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1516 (1465 to 1542, n=5) |

## S7 same-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| select_longtask_count | 2 (2 to 2, n=5) |
| select_longtask_max_ms | 244 (235 to 258, n=5) |
| tap_to_route_visible_ms | 765 (720 to 779, n=5) |
| cold_map_ready_ms (context) | 1560 (1434 to 1619, n=5) |

## S8 cross-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_route_visible_ms | 337 (322 to 369, n=5) |
| go_to_dialog_ms | 365 (326 to 511, n=5) |
| select_longtask_count | 2 (1 to 3, n=5) |
| select_longtask_max_ms | 152 (151 to 178, n=5) |
| tap_to_route_visible_ms | 731 (690 to 846, n=5) |
| cold_map_ready_ms (context) | 1493 (1445 to 1559, n=5) |

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

