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
| choice_to_floor_switch_ms | 3715 (3693 to 3754, n=5) |
| choice_to_route_visible_ms | 428 (411 to 486, n=5) |
| cpu_bins | 22 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 67 (60 to 70, n=5) |
| fps_avg | 52.8 (51.8 to 52.9, n=5) |
| frames | 341 (337 to 342, n=5) |
| frames_over_50ms | 7 (6 to 8, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 19.9 (17.6 to 21.9, n=5) |
| longtask_count | 2 (1 to 3, n=5) |
| longtask_max_ms | 271 (262 to 293, n=5) |
| longtask_sum_ms | 314 (271 to 421, n=5) |
| pct_frames_over_33ms | 2.9 (2.7 to 3.6, n=5) |
| playback_duration_ms | 6025 (6019 to 6028, n=5) |
| route_visible_rel_ms | 428 (411 to 486, n=5) |
| script_ms_per_frame | 3.4 (3.02 to 3.55, n=5) |
| script_ms_per_frame_bin_p95 | 8 (7.42 to 9.9, n=5) |
| switch_rel_ms | 3715 (3693 to 3754, n=5) |
| task_ms_per_frame | 6.53 (5.95 to 6.66, n=5) |
| task_ms_per_frame_bin_median | 4.83 (4.57 to 5.32, n=5) |
| task_ms_per_frame_bin_p95 | 13.04 (11.59 to 14.08, n=5) |
| window_ms | 6435 (6426 to 6494, n=5) |
| cold_map_ready_ms (context) | 1506 (1441 to 1522, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 404 (337 to 429, n=5) |
| first.longtask_count_pm1s | 6 (6 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 830 (756 to 870, n=5) |
| revisit.floor_change_to_first_frame_ms | 66 (49 to 67, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1483 (1469 to 1553, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

