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
| choice_to_floor_switch_ms | 3711 (3707 to 3753, n=5) |
| choice_to_route_visible_ms | 433 (431 to 475, n=5) |
| cpu_bins | 22 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 66 (58 to 71, n=5) |
| fps_avg | 52.7 (52.5 to 52.9, n=5) |
| frames | 340 (338 to 342, n=5) |
| frames_over_50ms | 6 (5 to 7, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 20.1 (18.4 to 23.6, n=5) |
| longtask_count | 2 (2 to 2, n=5) |
| longtask_max_ms | 261 (254 to 280, n=5) |
| longtask_sum_ms | 311 (304 to 330, n=5) |
| pct_frames_over_33ms | 2.9 (2.7 to 3.5, n=5) |
| playback_duration_ms | 6029 (6013 to 6030, n=5) |
| route_visible_rel_ms | 433 (431 to 475, n=5) |
| script_ms_per_frame | 3.4 (3.28 to 3.58, n=5) |
| script_ms_per_frame_bin_p95 | 8.13 (7.19 to 10.69, n=5) |
| switch_rel_ms | 3711 (3707 to 3753, n=5) |
| task_ms_per_frame | 6.62 (6.25 to 6.85, n=5) |
| task_ms_per_frame_bin_median | 5.06 (4.81 to 5.23, n=5) |
| task_ms_per_frame_bin_p95 | 13.75 (12.55 to 14.4, n=5) |
| window_ms | 6451 (6433 to 6487, n=5) |
| cold_map_ready_ms (context) | 1495 (1466 to 1552, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 409 (347 to 464, n=5) |
| first.longtask_count_pm1s | 7 (6 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 848 (727 to 888, n=5) |
| revisit.floor_change_to_first_frame_ms | 53 (49 to 67, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1494 (1448 to 1538, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

