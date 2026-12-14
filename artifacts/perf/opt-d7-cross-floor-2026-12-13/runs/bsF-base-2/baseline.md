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
| choice_to_floor_switch_ms | 3727 (3720 to 3775, n=5) |
| choice_to_route_visible_ms | 476 (450 to 500, n=5) |
| cpu_bins | 22 (22 to 22, n=5) |
| floor_switch_to_first_frame_ms | 63 (60 to 68, n=5) |
| fps_avg | 52.6 (52 to 52.8, n=5) |
| frames | 341 (337 to 342, n=5) |
| frames_over_50ms | 7 (6 to 9, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 21.8 (18.1 to 22.5, n=5) |
| longtask_count | 2 (1 to 2, n=5) |
| longtask_max_ms | 284 (276 to 325, n=5) |
| longtask_sum_ms | 340 (276 to 401, n=5) |
| pct_frames_over_33ms | 2.9 (2.6 to 3.3, n=5) |
| playback_duration_ms | 6027 (6017 to 6031, n=5) |
| route_visible_rel_ms | 476 (450 to 500, n=5) |
| script_ms_per_frame | 3.74 (3.08 to 3.83, n=5) |
| script_ms_per_frame_bin_p95 | 8.52 (7.43 to 10.85, n=5) |
| switch_rel_ms | 3727 (3720 to 3775, n=5) |
| task_ms_per_frame | 6.76 (6.07 to 6.99, n=5) |
| task_ms_per_frame_bin_median | 4.86 (4.58 to 5.07, n=5) |
| task_ms_per_frame_bin_p95 | 14.63 (12.45 to 15.45, n=5) |
| window_ms | 6474 (6463 to 6501, n=5) |
| cold_map_ready_ms (context) | 1536 (1440 to 1571, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 429 (340 to 452, n=5) |
| first.longtask_count_pm1s | 6 (5 to 8, n=5) |
| first.longtask_sum_pm1s_ms | 813 (703 to 871, n=5) |
| revisit.floor_change_to_first_frame_ms | 67 (50 to 68, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1511 (1392 to 1537, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

