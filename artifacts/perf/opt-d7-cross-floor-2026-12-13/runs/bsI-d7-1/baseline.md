# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3950/
- Build ID: y0HsYfkAUnO_zpsrbcCiF (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3703 (3640 to 3742, n=5) |
| choice_to_route_visible_ms | 464 (403 to 508, n=5) |
| cpu_bins | 22 (22 to 22, n=5) |
| floor_switch_to_first_frame_ms | 114 (109 to 124, n=5) |
| fps_avg | 52.7 (51.9 to 53.1, n=5) |
| frames | 339 (338 to 342, n=5) |
| frames_over_50ms | 6 (4 to 7, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 20.1 (18 to 22.6, n=5) |
| longtask_count | 1 (1 to 2, n=5) |
| longtask_max_ms | 278 (264 to 316, n=5) |
| longtask_sum_ms | 278 (264 to 393, n=5) |
| pct_frames_over_33ms | 2.9 (2.7 to 3.3, n=5) |
| playback_duration_ms | 6024 (6005 to 6033, n=5) |
| route_visible_rel_ms | 464 (403 to 508, n=5) |
| script_ms_per_frame | 3.74 (3.24 to 4.24, n=5) |
| script_ms_per_frame_bin_p95 | 8.98 (7.38 to 11.85, n=5) |
| switch_rel_ms | 3703 (3640 to 3742, n=5) |
| task_ms_per_frame | 6.9 (6.45 to 7.64, n=5) |
| task_ms_per_frame_bin_median | 5.22 (5 to 5.26, n=5) |
| task_ms_per_frame_bin_p95 | 13.98 (12.22 to 16.57, n=5) |
| window_ms | 6483 (6408 to 6514, n=5) |
| cold_map_ready_ms (context) | 1511 (1435 to 1591, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 432 (398 to 450, n=5) |
| first.longtask_count_pm1s | 6 (5 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 745 (688 to 857, n=5) |
| revisit.floor_change_to_first_frame_ms | 66 (51 to 67, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1505 (1472 to 1554, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

