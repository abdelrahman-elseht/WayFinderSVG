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
| choice_to_floor_switch_ms | 3674 (3659 to 3699, n=5) |
| choice_to_route_visible_ms | 427 (411 to 459, n=5) |
| cpu_bins | 22 (22 to 22, n=5) |
| floor_switch_to_first_frame_ms | 111 (100 to 128, n=5) |
| fps_avg | 52.8 (52.7 to 53.2, n=5) |
| frames | 342 (339 to 343, n=5) |
| frames_over_50ms | 6 (4 to 6, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 18.2 (17.8 to 20.5, n=5) |
| longtask_count | 1 (1 to 1, n=5) |
| longtask_max_ms | 271 (260 to 273, n=5) |
| longtask_sum_ms | 271 (260 to 273, n=5) |
| pct_frames_over_33ms | 2.9 (2.6 to 3.2, n=5) |
| playback_duration_ms | 6025 (6014 to 6039, n=5) |
| route_visible_rel_ms | 427 (411 to 459, n=5) |
| script_ms_per_frame | 3.41 (3.09 to 3.59, n=5) |
| script_ms_per_frame_bin_p95 | 7.96 (7.15 to 8.89, n=5) |
| switch_rel_ms | 3674 (3659 to 3699, n=5) |
| task_ms_per_frame | 6.61 (5.99 to 6.73, n=5) |
| task_ms_per_frame_bin_median | 4.92 (4.62 to 5.25, n=5) |
| task_ms_per_frame_bin_p95 | 12.43 (11.63 to 14.25, n=5) |
| window_ms | 6435 (6416 to 6480, n=5) |
| cold_map_ready_ms (context) | 1490 (1400 to 1553, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 419 (346 to 508, n=5) |
| first.longtask_count_pm1s | 6 (6 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 760 (740 to 838, n=5) |
| revisit.floor_change_to_first_frame_ms | 51 (50 to 67, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1493 (1401 to 1544, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

