# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3944/
- Build ID: JJE74hln41GnRi6f69RWw (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3718 (3681 to 3796, n=5) |
| choice_to_route_visible_ms | 464 (435 to 544, n=5) |
| cpu_bins | 22 (22 to 22, n=5) |
| floor_switch_to_first_frame_ms | 345 (337 to 351, n=5) |
| fps_avg | 54 (53.8 to 54.2, n=5) |
| frames | 349 (349 to 351, n=5) |
| frames_over_50ms | 5 (5 to 5, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 17.7 (17.4 to 19.3, n=5) |
| longtask_count | 3 (3 to 3, n=5) |
| longtask_max_ms | 273 (254 to 278, n=5) |
| longtask_sum_ms | 500 (491 to 516, n=5) |
| pct_frames_over_33ms | 2.3 (2 to 2.6, n=5) |
| playback_duration_ms | 6018 (6010 to 6030, n=5) |
| route_visible_rel_ms | 464 (435 to 544, n=5) |
| script_ms_per_frame | 3.61 (3.42 to 3.89, n=5) |
| script_ms_per_frame_bin_p95 | 7.36 (7.29 to 7.98, n=5) |
| switch_rel_ms | 3718 (3681 to 3796, n=5) |
| task_ms_per_frame | 6.83 (6.62 to 7.11, n=5) |
| task_ms_per_frame_bin_median | 4.2 (4.08 to 4.26, n=5) |
| task_ms_per_frame_bin_p95 | 16.15 (15.25 to 16.49, n=5) |
| window_ms | 6469 (6426 to 6541, n=5) |
| cold_map_ready_ms (context) | 1540 (1456 to 1554, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

not measured

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

