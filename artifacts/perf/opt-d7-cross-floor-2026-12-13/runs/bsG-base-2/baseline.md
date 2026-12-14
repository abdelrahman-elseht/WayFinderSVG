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
| choice_to_floor_switch_ms | 3713 (3693 to 3819, n=5) |
| choice_to_route_visible_ms | 442 (413 to 546, n=5) |
| cpu_bins | 22 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 66 (61 to 67, n=5) |
| fps_avg | 52.9 (51.6 to 53, n=5) |
| frames | 341 (339 to 343, n=5) |
| frames_over_50ms | 7 (6 to 8, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 18.2 (17.8 to 21.2, n=5) |
| longtask_count | 1 (1 to 2, n=5) |
| longtask_max_ms | 267 (263 to 336, n=5) |
| longtask_sum_ms | 271 (263 to 413, n=5) |
| pct_frames_over_33ms | 2.9 (2.9 to 3.3, n=5) |
| playback_duration_ms | 6028 (6017 to 6032, n=5) |
| route_visible_rel_ms | 442 (413 to 546, n=5) |
| script_ms_per_frame | 3.25 (3.07 to 4.11, n=5) |
| script_ms_per_frame_bin_p95 | 8.06 (7.4 to 9.73, n=5) |
| switch_rel_ms | 3713 (3693 to 3819, n=5) |
| task_ms_per_frame | 6.13 (5.98 to 7.04, n=5) |
| task_ms_per_frame_bin_median | 4.79 (4.61 to 5.07, n=5) |
| task_ms_per_frame_bin_p95 | 13.14 (10.52 to 15.24, n=5) |
| window_ms | 6452 (6431 to 6564, n=5) |
| cold_map_ready_ms (context) | 1468 (1400 to 1574, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 402 (373 to 424, n=5) |
| first.longtask_count_pm1s | 6 (5 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 742 (735 to 874, n=5) |
| revisit.floor_change_to_first_frame_ms | 52 (49 to 67, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1521 (1374 to 1548, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

