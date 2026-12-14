# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3951/
- Build ID: UFtvu5hzTuTOGxOlDI_yD (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3705 (3687 to 3763, n=5) |
| choice_to_route_visible_ms | 427 (413 to 482, n=5) |
| cpu_bins | 22 (22 to 22, n=5) |
| floor_switch_to_first_frame_ms | 87 (77 to 169, n=5) |
| fps_avg | 52.5 (52.3 to 53, n=5) |
| frames | 340 (338 to 343, n=5) |
| frames_over_50ms | 7 (7 to 8, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 17.6 (17.5 to 21.2, n=5) |
| longtask_count | 1 (1 to 3, n=5) |
| longtask_max_ms | 262 (257 to 306, n=5) |
| longtask_sum_ms | 278 (257 to 433, n=5) |
| pct_frames_over_33ms | 2.7 (2.6 to 3.5, n=5) |
| playback_duration_ms | 6030 (6018 to 6033, n=5) |
| route_visible_rel_ms | 427 (413 to 482, n=5) |
| script_ms_per_frame | 3.17 (2.94 to 3.96, n=5) |
| script_ms_per_frame_bin_p95 | 7.95 (7.5 to 12.68, n=5) |
| switch_rel_ms | 3705 (3687 to 3763, n=5) |
| task_ms_per_frame | 6.11 (5.9 to 7.18, n=5) |
| task_ms_per_frame_bin_median | 4.76 (4.64 to 5.13, n=5) |
| task_ms_per_frame_bin_p95 | 13.98 (12.76 to 15.68, n=5) |
| window_ms | 6437 (6416 to 6499, n=5) |
| cold_map_ready_ms (context) | 1510 (1448 to 1585, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 472 (355 to 535, n=5) |
| first.longtask_count_pm1s | 7 (5 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 826 (686 to 912, n=5) |
| revisit.floor_change_to_first_frame_ms | 66 (65 to 67, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1547 (1408 to 1602, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

