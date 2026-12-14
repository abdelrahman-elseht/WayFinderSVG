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
| choice_to_floor_switch_ms | 3735 (3707 to 3762, n=5) |
| choice_to_route_visible_ms | 457 (450 to 484, n=5) |
| cpu_bins | 22 (22 to 22, n=5) |
| floor_switch_to_first_frame_ms | 66 (61 to 68, n=5) |
| fps_avg | 52.7 (51.6 to 53, n=5) |
| frames | 340 (334 to 342, n=5) |
| frames_over_50ms | 6 (6 to 7, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 19.5 (17.4 to 24.1, n=5) |
| longtask_count | 1 (1 to 3, n=5) |
| longtask_max_ms | 276 (258 to 313, n=5) |
| longtask_sum_ms | 276 (258 to 451, n=5) |
| pct_frames_over_33ms | 2.9 (2.7 to 4.2, n=5) |
| playback_duration_ms | 6013 (5997 to 6037, n=5) |
| route_visible_rel_ms | 457 (450 to 484, n=5) |
| script_ms_per_frame | 3.32 (3.26 to 4.13, n=5) |
| script_ms_per_frame_bin_p95 | 9.04 (6.97 to 10.05, n=5) |
| switch_rel_ms | 3735 (3707 to 3762, n=5) |
| task_ms_per_frame | 6.42 (6.15 to 7.4, n=5) |
| task_ms_per_frame_bin_median | 4.86 (4.66 to 5.29, n=5) |
| task_ms_per_frame_bin_p95 | 12.88 (11.52 to 17.2, n=5) |
| window_ms | 6453 (6430 to 6490, n=5) |
| cold_map_ready_ms (context) | 1511 (1489 to 1528, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 378 (335 to 430, n=5) |
| first.longtask_count_pm1s | 7 (5 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 785 (676 to 897, n=5) |
| revisit.floor_change_to_first_frame_ms | 53 (49 to 66, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1553 (1422 to 1592, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

