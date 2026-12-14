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
| choice_to_floor_switch_ms | 3712 (3691 to 3776, n=5) |
| choice_to_route_visible_ms | 448 (414 to 497, n=5) |
| cpu_bins | 22 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 65 (61 to 84, n=5) |
| fps_avg | 52.7 (52 to 52.9, n=5) |
| frames | 340 (337 to 342, n=5) |
| frames_over_50ms | 7 (5 to 7, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 19.2 (17.9 to 23.2, n=5) |
| longtask_count | 2 (2 to 2, n=5) |
| longtask_max_ms | 275 (259 to 312, n=5) |
| longtask_sum_ms | 326 (309 to 387, n=5) |
| pct_frames_over_33ms | 3.3 (2.9 to 3.5, n=5) |
| playback_duration_ms | 6021 (6017 to 6029, n=5) |
| route_visible_rel_ms | 448 (414 to 497, n=5) |
| script_ms_per_frame | 3.42 (3.13 to 3.97, n=5) |
| script_ms_per_frame_bin_p95 | 10.08 (6.69 to 13.35, n=5) |
| switch_rel_ms | 3712 (3691 to 3776, n=5) |
| task_ms_per_frame | 6.58 (6.3 to 7.15, n=5) |
| task_ms_per_frame_bin_median | 5.08 (4.81 to 5.27, n=5) |
| task_ms_per_frame_bin_p95 | 15.59 (11.31 to 16.34, n=5) |
| window_ms | 6452 (6429 to 6503, n=5) |
| cold_map_ready_ms (context) | 1538 (1426 to 1552, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 423 (365 to 468, n=5) |
| first.longtask_count_pm1s | 6 (5 to 8, n=5) |
| first.longtask_sum_pm1s_ms | 829 (687 to 936, n=5) |
| revisit.floor_change_to_first_frame_ms | 51 (49 to 66, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1496 (1460 to 1526, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

