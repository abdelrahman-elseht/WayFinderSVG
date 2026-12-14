# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3951/
- Build ID: zwUNnoBA744QuBdtZv3kh (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3692 (3658 to 3818, n=5) |
| choice_to_route_visible_ms | 449 (410 to 577, n=5) |
| cpu_bins | 22 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 101 (81 to 120, n=5) |
| fps_avg | 52.4 (51.8 to 53.2, n=5) |
| frames | 342 (339 to 343, n=5) |
| frames_over_50ms | 6 (5 to 8, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 18.7 (18.1 to 23.1, n=5) |
| longtask_count | 1 (1 to 3, n=5) |
| longtask_max_ms | 266 (254 to 307, n=5) |
| longtask_sum_ms | 280 (254 to 448, n=5) |
| pct_frames_over_33ms | 2.9 (2.7 to 3.5, n=5) |
| playback_duration_ms | 6028 (6018 to 6032, n=5) |
| route_visible_rel_ms | 449 (410 to 577, n=5) |
| script_ms_per_frame | 3.53 (3.16 to 3.97, n=5) |
| script_ms_per_frame_bin_p95 | 8.1 (7.39 to 12.96, n=5) |
| switch_rel_ms | 3692 (3658 to 3818, n=5) |
| task_ms_per_frame | 6.75 (6.09 to 7.07, n=5) |
| task_ms_per_frame_bin_median | 5.08 (4.72 to 5.34, n=5) |
| task_ms_per_frame_bin_p95 | 13.28 (10.8 to 19.04, n=5) |
| window_ms | 6466 (6415 to 6599, n=5) |
| cold_map_ready_ms (context) | 1520 (1400 to 5250, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 422 (355 to 511, n=5) |
| first.longtask_count_pm1s | 7 (5 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 808 (660 to 866, n=5) |
| revisit.floor_change_to_first_frame_ms | 67 (50 to 67, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1520 (1456 to 1569, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

