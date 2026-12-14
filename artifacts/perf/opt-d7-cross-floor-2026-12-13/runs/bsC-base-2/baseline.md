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
| choice_to_floor_switch_ms | 3705 (3693 to 3731, n=5) |
| choice_to_route_visible_ms | 429 (417 to 450, n=5) |
| cpu_bins | 22 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 67 (60 to 75, n=5) |
| fps_avg | 52.5 (52.3 to 52.9, n=5) |
| frames | 339 (337 to 341, n=5) |
| frames_over_50ms | 6 (6 to 8, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 21.9 (17.9 to 22.7, n=5) |
| longtask_count | 1 (1 to 3, n=5) |
| longtask_max_ms | 268 (257 to 282, n=5) |
| longtask_sum_ms | 277 (257 to 405, n=5) |
| pct_frames_over_33ms | 3.3 (2.6 to 3.9, n=5) |
| playback_duration_ms | 6024 (6018 to 6031, n=5) |
| route_visible_rel_ms | 429 (417 to 450, n=5) |
| script_ms_per_frame | 3.54 (3.05 to 3.73, n=5) |
| script_ms_per_frame_bin_p95 | 9.33 (7.61 to 11.37, n=5) |
| switch_rel_ms | 3705 (3693 to 3731, n=5) |
| task_ms_per_frame | 6.73 (5.96 to 7.01, n=5) |
| task_ms_per_frame_bin_median | 5.14 (4.59 to 5.24, n=5) |
| task_ms_per_frame_bin_p95 | 15.26 (13.42 to 18.29, n=5) |
| window_ms | 6437 (6435 to 6453, n=5) |
| cold_map_ready_ms (context) | 1507 (1420 to 1541, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 431 (397 to 488, n=5) |
| first.longtask_count_pm1s | 6 (6 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 740 (681 to 832, n=5) |
| revisit.floor_change_to_first_frame_ms | 51 (51 to 67, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1484 (1400 to 1562, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

