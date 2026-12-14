# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3948/
- Build ID: lwAuOogs0Vq-p3q3NfhWf (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3727 (3684 to 3760, n=5) |
| choice_to_route_visible_ms | 445 (411 to 484, n=5) |
| cpu_bins | 22 (22 to 22, n=5) |
| floor_switch_to_first_frame_ms | 63 (61 to 65, n=5) |
| fps_avg | 52.9 (52.4 to 53.2, n=5) |
| frames | 342 (341 to 343, n=5) |
| frames_over_50ms | 7 (6 to 7, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 19.2 (17.9 to 21.7, n=5) |
| longtask_count | 1 (1 to 2, n=5) |
| longtask_max_ms | 294 (266 to 315, n=5) |
| longtask_sum_ms | 294 (266 to 392, n=5) |
| pct_frames_over_33ms | 2.9 (2.3 to 3.2, n=5) |
| playback_duration_ms | 6025 (6017 to 6032, n=5) |
| route_visible_rel_ms | 445 (411 to 484, n=5) |
| script_ms_per_frame | 3.17 (3.12 to 3.85, n=5) |
| script_ms_per_frame_bin_p95 | 7.77 (7.47 to 8.6, n=5) |
| switch_rel_ms | 3727 (3684 to 3760, n=5) |
| task_ms_per_frame | 6.13 (6.13 to 7.07, n=5) |
| task_ms_per_frame_bin_median | 4.79 (4.58 to 5.22, n=5) |
| task_ms_per_frame_bin_p95 | 13.36 (12.28 to 14.95, n=5) |
| window_ms | 6464 (6428 to 6488, n=5) |
| cold_map_ready_ms (context) | 1497 (1454 to 1538, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 391 (347 to 438, n=5) |
| first.longtask_count_pm1s | 7 (5 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 783 (700 to 892, n=5) |
| revisit.floor_change_to_first_frame_ms | 50 (49 to 67, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1500 (1385 to 1534, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

