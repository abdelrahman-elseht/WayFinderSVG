# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3951/
- Build ID: zwUNnoBA744QuBdtZv3kh (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3686 (3642 to 3717, n=5) |
| choice_to_route_visible_ms | 440 (406 to 465, n=5) |
| cpu_bins | 22 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 106 (84 to 114, n=5) |
| fps_avg | 53.1 (53 to 53.3, n=5) |
| frames | 342 (341 to 344, n=5) |
| frames_over_50ms | 5 (5 to 6, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 19 (17.6 to 19.6, n=5) |
| longtask_count | 1 (1 to 1, n=5) |
| longtask_max_ms | 265 (255 to 274, n=5) |
| longtask_sum_ms | 265 (255 to 274, n=5) |
| pct_frames_over_33ms | 2.9 (2.4 to 3.2, n=5) |
| playback_duration_ms | 6016 (6012 to 6031, n=5) |
| route_visible_rel_ms | 440 (406 to 465, n=5) |
| script_ms_per_frame | 3.49 (3.05 to 3.6, n=5) |
| script_ms_per_frame_bin_p95 | 7.73 (6.87 to 8.51, n=5) |
| switch_rel_ms | 3686 (3642 to 3717, n=5) |
| task_ms_per_frame | 6.7 (6 to 6.79, n=5) |
| task_ms_per_frame_bin_median | 5.11 (4.75 to 5.16, n=5) |
| task_ms_per_frame_bin_p95 | 11.9 (11.13 to 13.31, n=5) |
| window_ms | 6441 (6419 to 6464, n=5) |
| cold_map_ready_ms (context) | 1508 (1486 to 1551, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 396 (334 to 468, n=5) |
| first.longtask_count_pm1s | 7 (6 to 8, n=5) |
| first.longtask_sum_pm1s_ms | 875 (741 to 902, n=5) |
| revisit.floor_change_to_first_frame_ms | 51 (49 to 67, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1511 (1427 to 1550, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

