# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3950/
- Build ID: y0HsYfkAUnO_zpsrbcCiF (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3720 (3665 to 3992, n=5) |
| choice_to_route_visible_ms | 466 (432 to 743, n=5) |
| cpu_bins | 22 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 109 (63 to 117, n=5) |
| fps_avg | 52.9 (51.4 to 53, n=5) |
| frames | 343 (340 to 348, n=5) |
| frames_over_50ms | 6 (6 to 7, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 20.4 (18.5 to 20.8, n=5) |
| longtask_count | 2 (1 to 4, n=5) |
| longtask_max_ms | 272 (237 to 309, n=5) |
| longtask_sum_ms | 336 (272 to 586, n=5) |
| pct_frames_over_33ms | 3.2 (2.6 to 3.5, n=5) |
| playback_duration_ms | 6026 (6019 to 6030, n=5) |
| route_visible_rel_ms | 466 (432 to 743, n=5) |
| script_ms_per_frame | 3.7 (3.4 to 4, n=5) |
| script_ms_per_frame_bin_p95 | 10.03 (7.35 to 11.16, n=5) |
| switch_rel_ms | 3720 (3665 to 3992, n=5) |
| task_ms_per_frame | 6.65 (6.4 to 7.22, n=5) |
| task_ms_per_frame_bin_median | 4.8 (4.56 to 5.09, n=5) |
| task_ms_per_frame_bin_p95 | 14.11 (11.81 to 14.65, n=5) |
| window_ms | 6470 (6436 to 6749, n=5) |
| cold_map_ready_ms (context) | 1504 (1416 to 1563, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 415 (403 to 431, n=5) |
| first.longtask_count_pm1s | 6 (5 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 800 (696 to 885, n=5) |
| revisit.floor_change_to_first_frame_ms | 51 (51 to 66, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1507 (1445 to 1538, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

