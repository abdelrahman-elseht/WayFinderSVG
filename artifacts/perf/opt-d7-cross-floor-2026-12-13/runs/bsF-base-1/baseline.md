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
| choice_to_floor_switch_ms | 3709 (3689 to 3728, n=5) |
| choice_to_route_visible_ms | 429 (407 to 450, n=5) |
| cpu_bins | 23 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 64 (58 to 67, n=5) |
| fps_avg | 52.7 (52.5 to 53.2, n=5) |
| frames | 341 (338 to 341, n=5) |
| frames_over_50ms | 6 (6 to 8, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 17.9 (17.5 to 19.3, n=5) |
| longtask_count | 1 (1 to 2, n=5) |
| longtask_max_ms | 266 (255 to 276, n=5) |
| longtask_sum_ms | 275 (255 to 327, n=5) |
| pct_frames_over_33ms | 3 (2.4 to 3.2, n=5) |
| playback_duration_ms | 6025 (6018 to 6027, n=5) |
| route_visible_rel_ms | 429 (407 to 450, n=5) |
| script_ms_per_frame | 3.2 (2.91 to 3.63, n=5) |
| script_ms_per_frame_bin_p95 | 7.81 (7.28 to 14.09, n=5) |
| switch_rel_ms | 3709 (3689 to 3728, n=5) |
| task_ms_per_frame | 6.42 (5.85 to 6.85, n=5) |
| task_ms_per_frame_bin_median | 5 (4.67 to 5.17, n=5) |
| task_ms_per_frame_bin_p95 | 12.44 (11.68 to 17.18, n=5) |
| window_ms | 6440 (6424 to 6461, n=5) |
| cold_map_ready_ms (context) | 1477 (1440 to 1501, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 402 (357 to 472, n=5) |
| first.longtask_count_pm1s | 6 (5 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 840 (701 to 891, n=5) |
| revisit.floor_change_to_first_frame_ms | 51 (49 to 51, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1525 (1438 to 1561, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

