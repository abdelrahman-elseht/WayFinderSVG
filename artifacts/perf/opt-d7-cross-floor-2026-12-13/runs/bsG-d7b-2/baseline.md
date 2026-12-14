# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3951/
- Build ID: 0xxSWwHiUDJ8s5HBHtUWV (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3745 (3667 to 3779, n=5) |
| choice_to_route_visible_ms | 461 (395 to 499, n=5) |
| cpu_bins | 23 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 86 (77 to 176, n=5) |
| fps_avg | 52.3 (51.5 to 53.4, n=5) |
| frames | 339 (337 to 344, n=5) |
| frames_over_50ms | 7 (6 to 8, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 20.3 (17.5 to 22.5, n=5) |
| longtask_count | 2 (2 to 3, n=5) |
| longtask_max_ms | 290 (260 to 311, n=5) |
| longtask_sum_ms | 341 (311 to 437, n=5) |
| pct_frames_over_33ms | 3 (2.1 to 3.8, n=5) |
| playback_duration_ms | 6036 (6036 to 6044, n=5) |
| route_visible_rel_ms | 461 (395 to 499, n=5) |
| script_ms_per_frame | 3.4 (2.65 to 3.79, n=5) |
| script_ms_per_frame_bin_p95 | 8.35 (6.57 to 8.88, n=5) |
| switch_rel_ms | 3745 (3667 to 3779, n=5) |
| task_ms_per_frame | 6.17 (5.45 to 6.83, n=5) |
| task_ms_per_frame_bin_median | 4.6 (4.54 to 5.07, n=5) |
| task_ms_per_frame_bin_p95 | 13.09 (11.14 to 13.92, n=5) |
| window_ms | 6490 (6417 to 6524, n=5) |
| cold_map_ready_ms (context) | 1423 (1356 to 1506, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 423 (290 to 474, n=5) |
| first.longtask_count_pm1s | 6 (6 to 8, n=5) |
| first.longtask_sum_pm1s_ms | 812 (668 to 893, n=5) |
| revisit.floor_change_to_first_frame_ms | 50 (49 to 66, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1472 (1451 to 1506, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

