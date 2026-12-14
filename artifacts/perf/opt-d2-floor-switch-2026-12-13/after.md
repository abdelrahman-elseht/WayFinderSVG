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
| fps_avg | 59.9 (59.4 to 60, n=5) |
| frames | 118 (117 to 118, n=5) |
| frames_over_50ms | 0 (0 to 0, n=5) |
| interval_p50_ms | 16.7 (16.6 to 16.7, n=5) |
| interval_p95_ms | 18.6 (18.4 to 19.4, n=5) |
| longtask_count | 0 (0 to 0, n=5) |
| longtask_max_ms | 0 (0 to 0, n=5) |
| longtask_sum_ms | 0 (0 to 0, n=5) |
| pct_frames_over_33ms | 0 (0 to 0, n=5) |
| playback_duration_ms | 1953 (1949 to 1955, n=5) |
| script_ms_per_frame | 2.34 (2.12 to 2.47, n=5) |
| script_ms_per_frame_bin_p95 | 2.49 (2.17 to 2.93, n=5) |
| tap_to_route_visible_ms | 806 (766 to 825, n=5) |
| task_ms_per_frame | 4.74 (4.48 to 5.19, n=5) |
| task_ms_per_frame_bin_median | 4.69 (4.3 to 5.37, n=5) |
| task_ms_per_frame_bin_p95 | 5.31 (4.53 to 6, n=5) |
| window_ms | 1953 (1949 to 1955, n=5) |
| cold_map_ready_ms (context) | 1516 (1405 to 1579, n=5) |

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3713 (3701 to 3762, n=5) |
| choice_to_route_visible_ms | 482 (455 to 522, n=5) |
| cpu_bins | 22 (21 to 22, n=5) |
| floor_switch_to_first_frame_ms | 379 (371 to 412, n=5) |
| fps_avg | 53.2 (53 to 54.2, n=5) |
| frames | 348 (343 to 351, n=5) |
| frames_over_50ms | 7 (6 to 7, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 18.1 (17.5 to 18.9, n=5) |
| longtask_count | 4 (3 to 4, n=5) |
| longtask_max_ms | 265 (255 to 349, n=5) |
| longtask_sum_ms | 585 (464 to 634, n=5) |
| pct_frames_over_33ms | 2 (1.7 to 2.3, n=5) |
| playback_duration_ms | 6020 (6016 to 6025, n=5) |
| route_visible_rel_ms | 482 (455 to 522, n=5) |
| script_ms_per_frame | 4.39 (3.84 to 4.79, n=5) |
| script_ms_per_frame_bin_p95 | 10.77 (3.82 to 14.62, n=5) |
| switch_rel_ms | 3713 (3701 to 3762, n=5) |
| task_ms_per_frame | 7.46 (6.82 to 8.14, n=5) |
| task_ms_per_frame_bin_median | 4.67 (4.5 to 5.27, n=5) |
| task_ms_per_frame_bin_p95 | 18.45 (17.37 to 26.09, n=5) |
| window_ms | 6479 (6450 to 6526, n=5) |
| cold_map_ready_ms (context) | 1541 (1493 to 1672, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 462 (401 to 501, n=5) |
| first.longtask_count_pm1s | 6 (6 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 780 (742 to 843, n=5) |
| revisit.floor_change_to_first_frame_ms | 99 (89 to 101, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1460 (1450 to 1477, n=5) |

## S1 same-floor GF playback (3840x2160 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| cpu_bins | 6 (6 to 6, n=5) |
| fps_avg | 59.4 (57.8 to 60.3, n=5) |
| frames | 117 (114 to 119, n=5) |
| frames_over_50ms | 0 (0 to 0, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 19 (18.4 to 21, n=5) |
| longtask_count | 0 (0 to 0, n=5) |
| longtask_max_ms | 0 (0 to 0, n=5) |
| longtask_sum_ms | 0 (0 to 0, n=5) |
| pct_frames_over_33ms | 0.9 (0 to 1.8, n=5) |
| playback_duration_ms | 1954 (1951 to 1960, n=5) |
| script_ms_per_frame | 2.9 (2.5 to 3.49, n=5) |
| script_ms_per_frame_bin_p95 | 3.05 (2.82 to 3.28, n=5) |
| tap_to_route_visible_ms | 845 (803 to 874, n=5) |
| task_ms_per_frame | 5.55 (4.91 to 6.1, n=5) |
| task_ms_per_frame_bin_median | 5.22 (4.77 to 5.4, n=5) |
| task_ms_per_frame_bin_p95 | 5.96 (5.8 to 6.49, n=5) |
| window_ms | 1954 (1951 to 1960, n=5) |
| cold_map_ready_ms (context) | 1540 (1500 to 1603, n=5) |

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3742 (3725 to 3759, n=5) |
| choice_to_route_visible_ms | 475 (450 to 492, n=5) |
| cpu_bins | 22 (21 to 22, n=5) |
| floor_switch_to_first_frame_ms | 373 (367 to 418, n=5) |
| fps_avg | 52.8 (52.5 to 53, n=5) |
| frames | 342 (340 to 343, n=5) |
| frames_over_50ms | 7 (7 to 7, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 18.1 (17.6 to 19, n=5) |
| longtask_count | 4 (4 to 5, n=5) |
| longtask_max_ms | 288 (264 to 307, n=5) |
| longtask_sum_ms | 580 (555 to 622, n=5) |
| pct_frames_over_33ms | 2.1 (2 to 2.7, n=5) |
| playback_duration_ms | 5906 (5904 to 5918, n=5) |
| route_visible_rel_ms | 475 (450 to 492, n=5) |
| script_ms_per_frame | 4.63 (4.62 to 4.73, n=5) |
| script_ms_per_frame_bin_p95 | 14.86 (10.72 to 15.68, n=5) |
| switch_rel_ms | 3742 (3725 to 3759, n=5) |
| task_ms_per_frame | 7.78 (7.71 to 8.07, n=5) |
| task_ms_per_frame_bin_median | 4.89 (4.81 to 5.15, n=5) |
| task_ms_per_frame_bin_p95 | 19.99 (17.86 to 21.85, n=5) |
| window_ms | 6487 (6454 to 6501, n=5) |
| cold_map_ready_ms (context) | 1532 (1450 to 1573, n=5) |

