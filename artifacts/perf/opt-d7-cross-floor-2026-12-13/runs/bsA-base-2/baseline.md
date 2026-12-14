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
| choice_to_floor_switch_ms | 3711 (3691 to 3759, n=5) |
| choice_to_route_visible_ms | 446 (415 to 482, n=5) |
| cpu_bins | 22 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 63 (59 to 66, n=5) |
| fps_avg | 53 (52.5 to 53.4, n=5) |
| frames | 342 (342 to 344, n=5) |
| frames_over_50ms | 7 (6 to 7, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 18.8 (17.9 to 21, n=5) |
| longtask_count | 1 (1 to 2, n=5) |
| longtask_max_ms | 266 (254 to 282, n=5) |
| longtask_sum_ms | 282 (254 to 316, n=5) |
| pct_frames_over_33ms | 2.9 (2.9 to 3.2, n=5) |
| playback_duration_ms | 6025 (6020 to 6033, n=5) |
| route_visible_rel_ms | 446 (415 to 482, n=5) |
| script_ms_per_frame | 3.35 (3.16 to 3.47, n=5) |
| script_ms_per_frame_bin_p95 | 7.51 (7.46 to 8.41, n=5) |
| switch_rel_ms | 3711 (3691 to 3759, n=5) |
| task_ms_per_frame | 6.41 (6.05 to 6.63, n=5) |
| task_ms_per_frame_bin_median | 5.08 (4.7 to 5.24, n=5) |
| task_ms_per_frame_bin_p95 | 13.33 (11.91 to 14.77, n=5) |
| window_ms | 6452 (6428 to 6501, n=5) |
| cold_map_ready_ms (context) | 1524 (1493 to 1552, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 451 (428 to 512, n=5) |
| first.longtask_count_pm1s | 7 (5 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 819 (686 to 905, n=5) |
| revisit.floor_change_to_first_frame_ms | 55 (49 to 66, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1509 (1394 to 1549, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

