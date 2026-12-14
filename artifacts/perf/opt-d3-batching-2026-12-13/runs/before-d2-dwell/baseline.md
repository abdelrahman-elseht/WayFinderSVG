# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3942/
- Build ID: 2Ohahzb1B1iZKLi5d_Q0F (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3461 (3433 to 3469, n=5) |
| choice_to_route_visible_ms | 215 (200 to 239, n=5) |
| cpu_bins | 22 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 387 (371 to 412, n=5) |
| fps_avg | 55.6 (55.2 to 56.1, n=5) |
| frames | 346 (345 to 348, n=5) |
| frames_over_50ms | 6 (4 to 6, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 17.3 (17.2 to 18, n=5) |
| longtask_count | 3 (3 to 3, n=5) |
| longtask_max_ms | 150 (139 to 172, n=5) |
| longtask_sum_ms | 270 (266 to 300, n=5) |
| pct_frames_over_33ms | 1.7 (1.7 to 1.7, n=5) |
| playback_duration_ms | 6021 (6012 to 6027, n=5) |
| route_visible_rel_ms | 215 (200 to 239, n=5) |
| script_ms_per_frame | 3.27 (2.99 to 3.54, n=5) |
| script_ms_per_frame_bin_p95 | 4.18 (3.37 to 6.98, n=5) |
| switch_rel_ms | 3461 (3433 to 3469, n=5) |
| task_ms_per_frame | 6.53 (5.81 to 6.84, n=5) |
| task_ms_per_frame_bin_median | 5.06 (4.42 to 5.52, n=5) |
| task_ms_per_frame_bin_p95 | 7.73 (5.89 to 19.38, n=5) |
| window_ms | 6213 (6204 to 6232, n=5) |
| cold_map_ready_ms (context) | 1527 (1503 to 1563, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 170 (156 to 172, n=5) |
| first.longtask_count_pm1s | 0 (0 to 0, n=5) |
| first.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| revisit.floor_change_to_first_frame_ms | 101 (91 to 108, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1571 (1529 to 1593, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

