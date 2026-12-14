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
| choice_to_floor_switch_ms | 3688 (3674 to 3708, n=5) |
| choice_to_route_visible_ms | 443 (425 to 463, n=5) |
| cpu_bins | 22 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 108 (82 to 125, n=5) |
| fps_avg | 52.8 (52.4 to 53.4, n=5) |
| frames | 341 (338 to 345, n=5) |
| frames_over_50ms | 5 (5 to 6, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 20 (19.5 to 21.5, n=5) |
| longtask_count | 1 (1 to 2, n=5) |
| longtask_max_ms | 271 (262 to 280, n=5) |
| longtask_sum_ms | 280 (262 to 319, n=5) |
| pct_frames_over_33ms | 2.7 (2.6 to 3.2, n=5) |
| playback_duration_ms | 6027 (6022 to 6034, n=5) |
| route_visible_rel_ms | 443 (425 to 463, n=5) |
| script_ms_per_frame | 3.59 (2.94 to 3.68, n=5) |
| script_ms_per_frame_bin_p95 | 8.41 (6.61 to 8.93, n=5) |
| switch_rel_ms | 3688 (3674 to 3708, n=5) |
| task_ms_per_frame | 6.79 (5.91 to 6.88, n=5) |
| task_ms_per_frame_bin_median | 4.98 (4.75 to 5.24, n=5) |
| task_ms_per_frame_bin_p95 | 11.57 (10.39 to 13.39, n=5) |
| window_ms | 6455 (6434 to 6480, n=5) |
| cold_map_ready_ms (context) | 1505 (1466 to 1553, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 419 (322 to 514, n=5) |
| first.longtask_count_pm1s | 6 (5 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 751 (707 to 880, n=5) |
| revisit.floor_change_to_first_frame_ms | 67 (50 to 68, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1537 (1489 to 1552, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

