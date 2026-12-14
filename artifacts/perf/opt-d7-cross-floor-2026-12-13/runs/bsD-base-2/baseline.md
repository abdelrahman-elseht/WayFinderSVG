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
| choice_to_floor_switch_ms | 3723 (3707 to 3740, n=5) |
| choice_to_route_visible_ms | 448 (433 to 465, n=5) |
| cpu_bins | 22 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 65 (63 to 67, n=5) |
| fps_avg | 52.5 (52.1 to 53, n=5) |
| frames | 340 (339 to 342, n=5) |
| frames_over_50ms | 7 (6 to 8, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 18.7 (18.3 to 20.6, n=5) |
| longtask_count | 2 (1 to 2, n=5) |
| longtask_max_ms | 268 (258 to 295, n=5) |
| longtask_sum_ms | 318 (258 to 345, n=5) |
| pct_frames_over_33ms | 2.9 (2.6 to 3.6, n=5) |
| playback_duration_ms | 6020 (6012 to 6042, n=5) |
| route_visible_rel_ms | 448 (433 to 465, n=5) |
| script_ms_per_frame | 3.4 (3.23 to 3.67, n=5) |
| script_ms_per_frame_bin_p95 | 8.15 (6.4 to 10.49, n=5) |
| switch_rel_ms | 3723 (3707 to 3740, n=5) |
| task_ms_per_frame | 6.48 (6.18 to 6.86, n=5) |
| task_ms_per_frame_bin_median | 5.02 (4.65 to 5.19, n=5) |
| task_ms_per_frame_bin_p95 | 13.47 (10.83 to 14.43, n=5) |
| window_ms | 6453 (6435 to 6485, n=5) |
| cold_map_ready_ms (context) | 1548 (1415 to 1567, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 374 (345 to 444, n=5) |
| first.longtask_count_pm1s | 6 (6 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 777 (726 to 887, n=5) |
| revisit.floor_change_to_first_frame_ms | 67 (55 to 68, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1525 (1448 to 1572, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

