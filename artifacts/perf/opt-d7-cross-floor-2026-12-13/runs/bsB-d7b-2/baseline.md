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
| choice_to_floor_switch_ms | 3688 (3665 to 3702, n=5) |
| choice_to_route_visible_ms | 444 (423 to 447, n=5) |
| cpu_bins | 22 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 103 (98 to 111, n=5) |
| fps_avg | 52.8 (52.6 to 53, n=5) |
| frames | 340 (339 to 343, n=5) |
| frames_over_50ms | 7 (6 to 7, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 18.3 (17.6 to 21.3, n=5) |
| longtask_count | 1 (1 to 1, n=5) |
| longtask_max_ms | 266 (260 to 285, n=5) |
| longtask_sum_ms | 266 (260 to 285, n=5) |
| pct_frames_over_33ms | 2.9 (2.7 to 3.2, n=5) |
| playback_duration_ms | 6028 (6021 to 6029, n=5) |
| route_visible_rel_ms | 444 (423 to 447, n=5) |
| script_ms_per_frame | 3.42 (3.07 to 3.49, n=5) |
| script_ms_per_frame_bin_p95 | 7.82 (7.04 to 8.83, n=5) |
| switch_rel_ms | 3688 (3665 to 3702, n=5) |
| task_ms_per_frame | 6.4 (6 to 6.65, n=5) |
| task_ms_per_frame_bin_median | 4.76 (4.68 to 5.34, n=5) |
| task_ms_per_frame_bin_p95 | 12.94 (11.81 to 13.73, n=5) |
| window_ms | 6450 (6429 to 6464, n=5) |
| cold_map_ready_ms (context) | 1518 (1496 to 1565, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 401 (345 to 411, n=5) |
| first.longtask_count_pm1s | 7 (6 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 811 (677 to 879, n=5) |
| revisit.floor_change_to_first_frame_ms | 50 (49 to 66, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1515 (1423 to 1522, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

