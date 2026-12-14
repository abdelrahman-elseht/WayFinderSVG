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
| choice_to_floor_switch_ms | 3717 (3689 to 3744, n=5) |
| choice_to_route_visible_ms | 437 (428 to 461, n=5) |
| cpu_bins | 22 (22 to 22, n=5) |
| floor_switch_to_first_frame_ms | 67 (64 to 69, n=5) |
| fps_avg | 52.1 (52 to 52.6, n=5) |
| frames | 337 (336 to 339, n=5) |
| frames_over_50ms | 7 (6 to 8, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 20.5 (19.4 to 23.2, n=5) |
| longtask_count | 2 (2 to 3, n=5) |
| longtask_max_ms | 276 (258 to 285, n=5) |
| longtask_sum_ms | 338 (326 to 399, n=5) |
| pct_frames_over_33ms | 3.9 (3.3 to 4.5, n=5) |
| playback_duration_ms | 6022 (6016 to 6023, n=5) |
| route_visible_rel_ms | 437 (428 to 461, n=5) |
| script_ms_per_frame | 3.62 (3.44 to 3.69, n=5) |
| script_ms_per_frame_bin_p95 | 9.9 (8.8 to 12.62, n=5) |
| switch_rel_ms | 3717 (3689 to 3744, n=5) |
| task_ms_per_frame | 6.81 (6.48 to 6.89, n=5) |
| task_ms_per_frame_bin_median | 5.11 (4.92 to 5.31, n=5) |
| task_ms_per_frame_bin_p95 | 15.43 (14.43 to 16.54, n=5) |
| window_ms | 6445 (6429 to 6468, n=5) |
| cold_map_ready_ms (context) | 1516 (1488 to 1615, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 427 (401 to 522, n=5) |
| first.longtask_count_pm1s | 7 (6 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 796 (750 to 826, n=5) |
| revisit.floor_change_to_first_frame_ms | 54 (49 to 67, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1469 (1465 to 1546, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

