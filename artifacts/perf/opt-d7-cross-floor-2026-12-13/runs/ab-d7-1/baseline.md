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
| choice_to_floor_switch_ms | 3661 (3656 to 3706, n=5) |
| choice_to_route_visible_ms | 425 (392 to 475, n=5) |
| cpu_bins | 22 (22 to 22, n=5) |
| floor_switch_to_first_frame_ms | 90 (80 to 123, n=5) |
| fps_avg | 53.1 (52.8 to 53.4, n=5) |
| frames | 342 (341 to 344, n=5) |
| frames_over_50ms | 5 (5 to 6, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 18.9 (17.6 to 21.9, n=5) |
| longtask_count | 1 (1 to 1, n=5) |
| longtask_max_ms | 260 (257 to 285, n=5) |
| longtask_sum_ms | 260 (257 to 285, n=5) |
| pct_frames_over_33ms | 2.6 (2.6 to 2.9, n=5) |
| playback_duration_ms | 6022 (6020 to 6026, n=5) |
| route_visible_rel_ms | 425 (392 to 475, n=5) |
| script_ms_per_frame | 3.13 (3.08 to 3.83, n=5) |
| script_ms_per_frame_bin_p95 | 6.95 (6.74 to 11.13, n=5) |
| switch_rel_ms | 3661 (3656 to 3706, n=5) |
| task_ms_per_frame | 6.3 (6.02 to 6.99, n=5) |
| task_ms_per_frame_bin_median | 4.86 (4.56 to 5.05, n=5) |
| task_ms_per_frame_bin_p95 | 11.93 (10.42 to 14.36, n=5) |
| window_ms | 6430 (6407 to 6481, n=5) |
| cold_map_ready_ms (context) | 1501 (1464 to 1705, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 415 (366 to 486, n=5) |
| first.longtask_count_pm1s | 6 (6 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 806 (713 to 852, n=5) |
| revisit.floor_change_to_first_frame_ms | 50 (50 to 67, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1485 (1413 to 1554, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

