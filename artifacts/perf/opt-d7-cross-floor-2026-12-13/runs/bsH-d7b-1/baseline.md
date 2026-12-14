# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3951/
- Build ID: dZ4a_bgdNcTO7XSqXOnEM (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3696 (3646 to 3727, n=5) |
| choice_to_route_visible_ms | 416 (371 to 449, n=5) |
| cpu_bins | 22 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 85 (76 to 193, n=5) |
| fps_avg | 52.9 (52 to 53, n=5) |
| frames | 339 (337 to 341, n=5) |
| frames_over_50ms | 6 (6 to 7, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 17.8 (17.4 to 18.1, n=5) |
| longtask_count | 2 (1 to 2, n=5) |
| longtask_max_ms | 264 (254 to 267, n=5) |
| longtask_sum_ms | 308 (267 to 320, n=5) |
| pct_frames_over_33ms | 2.7 (2.4 to 3.2, n=5) |
| playback_duration_ms | 6026 (6021 to 6039, n=5) |
| route_visible_rel_ms | 416 (371 to 449, n=5) |
| script_ms_per_frame | 2.81 (2.61 to 3.27, n=5) |
| script_ms_per_frame_bin_p95 | 7.67 (6.79 to 9.88, n=5) |
| switch_rel_ms | 3696 (3646 to 3727, n=5) |
| task_ms_per_frame | 5.55 (5.36 to 6.26, n=5) |
| task_ms_per_frame_bin_median | 4.47 (4.4 to 4.95, n=5) |
| task_ms_per_frame_bin_p95 | 12.59 (9.35 to 15.74, n=5) |
| window_ms | 6426 (6385 to 6465, n=5) |
| cold_map_ready_ms (context) | 1417 (1400 to 5230, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 361 (301 to 444, n=5) |
| first.longtask_count_pm1s | 6 (6 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 721 (638 to 769, n=5) |
| revisit.floor_change_to_first_frame_ms | 65 (51 to 69, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1449 (1391 to 1524, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

