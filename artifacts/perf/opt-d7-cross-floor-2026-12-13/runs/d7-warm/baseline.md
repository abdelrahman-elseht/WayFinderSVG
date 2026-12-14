# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3950/
- Build ID: y0HsYfkAUnO_zpsrbcCiF (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome persistent-profile (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 6, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| cpu_bins | 6 (6 to 7, n=6) |
| fps_avg | 59.45 (58.7 to 59.8, n=6) |
| frames | 117 (116 to 118, n=6) |
| frames_over_50ms | 0 (0 to 1, n=6) |
| interval_p50_ms | 16.7 (16.6 to 16.7, n=6) |
| interval_p95_ms | 18.65 (18.5 to 19.3, n=6) |
| longtask_count | 0 (0 to 0, n=6) |
| longtask_max_ms | 0 (0 to 0, n=6) |
| longtask_sum_ms | 0 (0 to 0, n=6) |
| pct_frames_over_33ms | 0.9 (0 to 1.7, n=6) |
| playback_duration_ms | 1947.5 (1939 to 1993, n=6) |
| script_ms_per_frame | 2.25 (2.12 to 2.32, n=6) |
| script_ms_per_frame_bin_p95 | 2.44 (2.33 to 2.53, n=6) |
| tap_to_route_visible_ms | 902 (689 to 962, n=6) |
| task_ms_per_frame | 5.89 (5.63 to 6.19, n=6) |
| task_ms_per_frame_bin_median | 5.8 (5.46 to 6.06, n=6) |
| task_ms_per_frame_bin_p95 | 6.28 (5.94 to 6.54, n=6) |
| window_ms | 1947.5 (1939 to 1993, n=6) |
| cold_map_ready_ms (context) | 1113.5 (1033 to 1413, n=6) |

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3693 (3657 to 3725, n=6) |
| choice_to_route_visible_ms | 444.5 (418 to 495, n=6) |
| cpu_bins | 22 (22 to 23, n=6) |
| floor_switch_to_first_frame_ms | 97.5 (71 to 115, n=6) |
| fps_avg | 56.05 (55.4 to 56.3, n=6) |
| frames | 362 (361 to 363, n=6) |
| frames_over_50ms | 2 (1 to 4, n=6) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=6) |
| interval_p95_ms | 18.1 (17.5 to 19.2, n=6) |
| longtask_count | 1 (1 to 2, n=6) |
| longtask_max_ms | 287 (263 to 324, n=6) |
| longtask_sum_ms | 304 (263 to 355, n=6) |
| pct_frames_over_33ms | 2.5 (1.9 to 2.8, n=6) |
| playback_duration_ms | 6024 (6017 to 6027, n=6) |
| route_visible_rel_ms | 444.5 (418 to 495, n=6) |
| script_ms_per_frame | 3.43 (3.31 to 3.89, n=6) |
| script_ms_per_frame_bin_p95 | 7.49 (6.16 to 8.78, n=6) |
| switch_rel_ms | 3693 (3657 to 3725, n=6) |
| task_ms_per_frame | 6.57 (6.39 to 7.33, n=6) |
| task_ms_per_frame_bin_median | 5.03 (4.76 to 5.31, n=6) |
| task_ms_per_frame_bin_p95 | 11.1 (9.49 to 13.6, n=6) |
| window_ms | 6456.5 (6428 to 6503, n=6) |
| cold_map_ready_ms (context) | 1100 (1039 to 1171, n=6) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 415.5 (376 to 421, n=6) |
| first.longtask_count_pm1s | 5 (5 to 6, n=6) |
| first.longtask_sum_pm1s_ms | 549 (521 to 593, n=6) |
| revisit.floor_change_to_first_frame_ms | 59.5 (49 to 67, n=6) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=6) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=6) |
| cold_map_ready_ms (context) | 1108.5 (1070 to 1171, n=6) |

## S7 same-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| select_longtask_count | 0 (0 to 0, n=6) |
| select_longtask_max_ms | 0 (0 to 0, n=6) |
| tap_to_route_visible_ms | 197 (195 to 200, n=6) |
| cold_map_ready_ms (context) | 1112.5 (1074 to 1120, n=6) |

## S8 cross-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_route_visible_ms | 201 (182 to 213, n=6) |
| dialog_longtask_count | 0 (0 to 0, n=6) |
| dialog_longtask_max_ms | 0 (0 to 0, n=6) |
| go_to_dialog_ms | 91.5 (85 to 93, n=6) |
| select_longtask_count | 0 (0 to 0, n=6) |
| select_longtask_max_ms | 0 (0 to 0, n=6) |
| tap_to_route_visible_ms | 292.5 (267 to 304, n=6) |
| cold_map_ready_ms (context) | 1112 (1028 to 1132, n=6) |

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

