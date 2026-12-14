# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3951/
- Build ID: ZVUi35PZ_23tipB_v_0zB (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3676 (3641 to 3698, n=5) |
| choice_to_route_visible_ms | 421 (384 to 447, n=5) |
| cpu_bins | 22 (22 to 22, n=5) |
| floor_switch_to_first_frame_ms | 109 (107 to 203, n=5) |
| fps_avg | 52.7 (52.1 to 53, n=5) |
| frames | 339 (336 to 342, n=5) |
| frames_over_50ms | 7 (6 to 7, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 18.3 (17.9 to 21.2, n=5) |
| longtask_count | 1 (1 to 2, n=5) |
| longtask_max_ms | 262 (255 to 268, n=5) |
| longtask_sum_ms | 262 (255 to 350, n=5) |
| pct_frames_over_33ms | 3 (2.6 to 3.2, n=5) |
| playback_duration_ms | 6021 (6018 to 6029, n=5) |
| route_visible_rel_ms | 421 (384 to 447, n=5) |
| script_ms_per_frame | 3.15 (3 to 3.95, n=5) |
| script_ms_per_frame_bin_p95 | 9.03 (7.53 to 10.12, n=5) |
| switch_rel_ms | 3676 (3641 to 3698, n=5) |
| task_ms_per_frame | 6.26 (5.85 to 7.27, n=5) |
| task_ms_per_frame_bin_median | 4.82 (4.58 to 5.27, n=5) |
| task_ms_per_frame_bin_p95 | 15 (12.55 to 15.51, n=5) |
| window_ms | 6440 (6389 to 6452, n=5) |
| cold_map_ready_ms (context) | 1509 (1451 to 5472, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 436 (373 to 498, n=5) |
| first.longtask_count_pm1s | 6 (6 to 8, n=5) |
| first.longtask_sum_pm1s_ms | 745 (738 to 874, n=5) |
| revisit.floor_change_to_first_frame_ms | 66 (50 to 67, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1513 (1453 to 1568, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

