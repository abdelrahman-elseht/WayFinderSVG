# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3951/
- Build ID: gHo7sKV5oGyZp6IG9T31s (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3712 (3683 to 3744, n=5) |
| choice_to_route_visible_ms | 435 (404 to 466, n=5) |
| cpu_bins | 22 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 84 (77 to 94, n=5) |
| fps_avg | 52.3 (51.9 to 52.5, n=5) |
| frames | 337 (337 to 338, n=5) |
| frames_over_50ms | 7 (6 to 8, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 21.9 (19 to 22.5, n=5) |
| longtask_count | 2 (1 to 3, n=5) |
| longtask_max_ms | 279 (256 to 313, n=5) |
| longtask_sum_ms | 329 (293 to 436, n=5) |
| pct_frames_over_33ms | 3 (3 to 3.9, n=5) |
| playback_duration_ms | 6027 (6016 to 6034, n=5) |
| route_visible_rel_ms | 435 (404 to 466, n=5) |
| script_ms_per_frame | 3.65 (3.35 to 4.03, n=5) |
| script_ms_per_frame_bin_p95 | 9.74 (9.13 to 11.63, n=5) |
| switch_rel_ms | 3712 (3683 to 3744, n=5) |
| task_ms_per_frame | 6.68 (6.36 to 7.23, n=5) |
| task_ms_per_frame_bin_median | 5.17 (4.74 to 5.3, n=5) |
| task_ms_per_frame_bin_p95 | 15.1 (14.18 to 17.18, n=5) |
| window_ms | 6454 (6416 to 6481, n=5) |
| cold_map_ready_ms (context) | 1539 (1411 to 5314, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 361 (339 to 496, n=5) |
| first.longtask_count_pm1s | 7 (6 to 8, n=5) |
| first.longtask_sum_pm1s_ms | 853 (707 to 939, n=5) |
| revisit.floor_change_to_first_frame_ms | 50 (49 to 67, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1508 (1457 to 1567, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

