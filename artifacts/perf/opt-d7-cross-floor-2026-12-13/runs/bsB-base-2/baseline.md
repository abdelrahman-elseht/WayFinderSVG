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
| choice_to_floor_switch_ms | 3713 (3689 to 3744, n=5) |
| choice_to_route_visible_ms | 430 (390 to 466, n=5) |
| cpu_bins | 22 (22 to 22, n=5) |
| floor_switch_to_first_frame_ms | 66 (64 to 70, n=5) |
| fps_avg | 52.6 (52.3 to 53, n=5) |
| frames | 341 (339 to 342, n=5) |
| frames_over_50ms | 6 (5 to 7, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 19.2 (17.9 to 21.6, n=5) |
| longtask_count | 2 (1 to 2, n=5) |
| longtask_max_ms | 281 (251 to 282, n=5) |
| longtask_sum_ms | 310 (282 to 333, n=5) |
| pct_frames_over_33ms | 2.9 (2.6 to 3.8, n=5) |
| playback_duration_ms | 6030 (6017 to 6046, n=5) |
| route_visible_rel_ms | 430 (390 to 466, n=5) |
| script_ms_per_frame | 3.32 (3.29 to 3.8, n=5) |
| script_ms_per_frame_bin_p95 | 8.61 (7.45 to 10.2, n=5) |
| switch_rel_ms | 3713 (3689 to 3744, n=5) |
| task_ms_per_frame | 6.52 (6.17 to 7.07, n=5) |
| task_ms_per_frame_bin_median | 4.95 (4.57 to 5.29, n=5) |
| task_ms_per_frame_bin_p95 | 13.05 (12.42 to 15.8, n=5) |
| window_ms | 6466 (6423 to 6487, n=5) |
| cold_map_ready_ms (context) | 1489 (1349 to 1565, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 409 (392 to 440, n=5) |
| first.longtask_count_pm1s | 6 (6 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 797 (729 to 882, n=5) |
| revisit.floor_change_to_first_frame_ms | 51 (48 to 67, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1488 (1398 to 1524, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

