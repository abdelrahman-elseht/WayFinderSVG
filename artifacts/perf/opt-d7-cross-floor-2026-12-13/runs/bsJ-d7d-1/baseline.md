# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3951/
- Build ID: CpY-21QyO4tKznnkzLnmm (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3703 (3640 to 3790, n=5) |
| choice_to_route_visible_ms | 448 (410 to 546, n=5) |
| cpu_bins | 22 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 111 (102 to 122, n=5) |
| fps_avg | 52.7 (51.8 to 53.2, n=5) |
| frames | 341 (337 to 342, n=5) |
| frames_over_50ms | 5 (4 to 7, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 21.1 (18.1 to 25.6, n=5) |
| longtask_count | 1 (1 to 2, n=5) |
| longtask_max_ms | 273 (259 to 372, n=5) |
| longtask_sum_ms | 302 (259 to 446, n=5) |
| pct_frames_over_33ms | 3.2 (2.6 to 3.6, n=5) |
| playback_duration_ms | 6023 (6021 to 6032, n=5) |
| route_visible_rel_ms | 448 (410 to 546, n=5) |
| script_ms_per_frame | 3.5 (3.21 to 4.15, n=5) |
| script_ms_per_frame_bin_p95 | 9.36 (6.98 to 16.47, n=5) |
| switch_rel_ms | 3703 (3640 to 3790, n=5) |
| task_ms_per_frame | 6.71 (6.18 to 7.35, n=5) |
| task_ms_per_frame_bin_median | 5.05 (4.51 to 5.16, n=5) |
| task_ms_per_frame_bin_p95 | 14.53 (12.15 to 19.83, n=5) |
| window_ms | 6469 (6417 to 6553, n=5) |
| cold_map_ready_ms (context) | 1511 (1483 to 5340, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 399 (322 to 504, n=5) |
| first.longtask_count_pm1s | 6 (5 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 829 (670 to 876, n=5) |
| revisit.floor_change_to_first_frame_ms | 67 (50 to 69, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1505 (1441 to 1556, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

