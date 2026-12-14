# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3944/
- Build ID: JJE74hln41GnRi6f69RWw (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| cpu_bins | 7 (6 to 7, n=5) |
| fps_avg | 59.4 (58.3 to 60.1, n=5) |
| frames | 117 (115 to 118, n=5) |
| frames_over_50ms | 0 (0 to 1, n=5) |
| interval_p50_ms | 16.6 (16.6 to 16.7, n=5) |
| interval_p95_ms | 18.4 (18.1 to 25.7, n=5) |
| longtask_count | 0 (0 to 1, n=5) |
| longtask_max_ms | 0 (0 to 77, n=5) |
| longtask_sum_ms | 0 (0 to 77, n=5) |
| pct_frames_over_33ms | 0.9 (0 to 4.4, n=5) |
| playback_duration_ms | 1954 (1947 to 1954, n=5) |
| script_ms_per_frame | 2.07 (1.81 to 5.5, n=5) |
| script_ms_per_frame_bin_p95 | 2.21 (2.13 to 10.57, n=5) |
| tap_to_route_visible_ms | 733 (698 to 2963, n=5) |
| task_ms_per_frame | 4.71 (4.21 to 8.56, n=5) |
| task_ms_per_frame_bin_median | 4.36 (3.91 to 4.83, n=5) |
| task_ms_per_frame_bin_p95 | 5.14 (4.6 to 15.22, n=5) |
| window_ms | 1954 (1947 to 1954, n=5) |
| cold_map_ready_ms (context) | 1394 (1332 to 5207, n=5) |

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3700 (3679 to 3731, n=5) |
| choice_to_route_visible_ms | 460 (447 to 482, n=5) |
| cpu_bins | 22 (22 to 22, n=5) |
| floor_switch_to_first_frame_ms | 336 (328 to 340, n=5) |
| fps_avg | 54.1 (53.5 to 54.2, n=5) |
| frames | 349 (347 to 352, n=5) |
| frames_over_50ms | 5 (5 to 6, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 17.5 (17.3 to 17.8, n=5) |
| longtask_count | 3 (3 to 4, n=5) |
| longtask_max_ms | 268 (258 to 276, n=5) |
| longtask_sum_ms | 507 (486 to 573, n=5) |
| pct_frames_over_33ms | 2.6 (2.3 to 3.2, n=5) |
| playback_duration_ms | 6018 (6016 to 6024, n=5) |
| route_visible_rel_ms | 460 (447 to 482, n=5) |
| script_ms_per_frame | 3.39 (3.19 to 3.97, n=5) |
| script_ms_per_frame_bin_p95 | 6.96 (6.37 to 10.86, n=5) |
| switch_rel_ms | 3700 (3679 to 3731, n=5) |
| task_ms_per_frame | 6.33 (6.22 to 7.3, n=5) |
| task_ms_per_frame_bin_median | 4.11 (3.79 to 4.24, n=5) |
| task_ms_per_frame_bin_p95 | 15.18 (14.87 to 19.09, n=5) |
| window_ms | 6457 (6442 to 6476, n=5) |
| cold_map_ready_ms (context) | 1499 (1483 to 1643, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 444 (347 to 471, n=5) |
| first.longtask_count_pm1s | 6 (6 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 806 (790 to 840, n=5) |
| revisit.floor_change_to_first_frame_ms | 53 (52 to 65, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1567 (1510 to 1573, n=5) |

## S7 same-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| select_longtask_count | 5 (4 to 5, n=5) |
| select_longtask_max_ms | 430 (405 to 485, n=5) |
| tap_to_route_visible_ms | 194 (191 to 237, n=5) |
| cold_map_ready_ms (context) | 1540 (1447 to 1572, n=5) |

## S8 cross-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_route_visible_ms | 310 (298 to 315, n=5) |
| go_to_dialog_ms | 192 (185 to 217, n=5) |
| select_longtask_count | 7 (6 to 7, n=5) |
| select_longtask_max_ms | 204 (194 to 206, n=5) |
| tap_to_route_visible_ms | 507 (482 to 528, n=5) |
| cold_map_ready_ms (context) | 1509 (1353 to 1565, n=5) |

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

