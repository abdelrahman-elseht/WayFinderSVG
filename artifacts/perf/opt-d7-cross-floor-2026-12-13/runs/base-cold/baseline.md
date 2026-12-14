# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3948/
- Build ID: lwAuOogs0Vq-p3q3NfhWf (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| cpu_bins | 6 (6 to 6, n=5) |
| fps_avg | 59 (58.2 to 60.2, n=5) |
| frames | 116 (114 to 118, n=5) |
| frames_over_50ms | 0 (0 to 1, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 18.7 (18.6 to 19.3, n=5) |
| longtask_count | 0 (0 to 0, n=5) |
| longtask_max_ms | 0 (0 to 0, n=5) |
| longtask_sum_ms | 0 (0 to 0, n=5) |
| pct_frames_over_33ms | 0.9 (0 to 1.8, n=5) |
| playback_duration_ms | 1948 (1928 to 1956, n=5) |
| script_ms_per_frame | 2.39 (2.23 to 2.51, n=5) |
| script_ms_per_frame_bin_p95 | 2.45 (2.3 to 2.68, n=5) |
| tap_to_route_visible_ms | 913 (884 to 1118, n=5) |
| task_ms_per_frame | 5.98 (5.94 to 6.47, n=5) |
| task_ms_per_frame_bin_median | 5.87 (5.55 to 6.31, n=5) |
| task_ms_per_frame_bin_p95 | 6.39 (6.07 to 6.84, n=5) |
| window_ms | 1948 (1928 to 1956, n=5) |
| cold_map_ready_ms (context) | 1525 (1408 to 1556, n=5) |

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3709 (3670 to 3749, n=5) |
| choice_to_route_visible_ms | 441 (410 to 460, n=5) |
| cpu_bins | 22 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 68 (62 to 78, n=5) |
| fps_avg | 52.7 (52.4 to 52.9, n=5) |
| frames | 339 (337 to 342, n=5) |
| frames_over_50ms | 7 (4 to 8, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 19.7 (17.9 to 21.4, n=5) |
| longtask_count | 2 (1 to 2, n=5) |
| longtask_max_ms | 270 (256 to 279, n=5) |
| longtask_sum_ms | 329 (267 to 342, n=5) |
| pct_frames_over_33ms | 3.2 (2.9 to 3.6, n=5) |
| playback_duration_ms | 6024 (6020 to 6045, n=5) |
| route_visible_rel_ms | 441 (410 to 460, n=5) |
| script_ms_per_frame | 3.5 (3.12 to 3.58, n=5) |
| script_ms_per_frame_bin_p95 | 8.07 (7.93 to 10.3, n=5) |
| switch_rel_ms | 3709 (3670 to 3749, n=5) |
| task_ms_per_frame | 6.52 (6.11 to 6.87, n=5) |
| task_ms_per_frame_bin_median | 5.01 (4.82 to 5.24, n=5) |
| task_ms_per_frame_bin_p95 | 13.92 (12.53 to 14.69, n=5) |
| window_ms | 6453 (6417 to 6483, n=5) |
| cold_map_ready_ms (context) | 1470 (1429 to 1582, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 398 (341 to 470, n=5) |
| first.longtask_count_pm1s | 6 (6 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 786 (728 to 836, n=5) |
| revisit.floor_change_to_first_frame_ms | 51 (49 to 68, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1513 (1393 to 1529, n=5) |

## S7 same-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| select_longtask_count | 1 (1 to 2, n=5) |
| select_longtask_max_ms | 74 (69 to 75, n=5) |
| tap_to_route_visible_ms | 173 (165 to 187, n=5) |
| cold_map_ready_ms (context) | 1528 (1499 to 1627, n=5) |

## S8 cross-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_route_visible_ms | 203 (199 to 214, n=5) |
| dialog_longtask_count | 0 (0 to 0, n=5) |
| dialog_longtask_max_ms | 0 (0 to 0, n=5) |
| go_to_dialog_ms | 110 (100 to 117, n=5) |
| select_longtask_count | 1 (1 to 1, n=5) |
| select_longtask_max_ms | 57 (56 to 61, n=5) |
| tap_to_route_visible_ms | 315 (298 to 331, n=5) |
| cold_map_ready_ms (context) | 1497 (1477 to 1574, n=5) |

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

