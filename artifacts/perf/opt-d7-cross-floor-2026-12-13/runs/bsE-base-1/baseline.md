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
| choice_to_floor_switch_ms | 3717 (3676 to 3752, n=5) |
| choice_to_route_visible_ms | 447 (399 to 473, n=5) |
| cpu_bins | 22 (22 to 22, n=5) |
| floor_switch_to_first_frame_ms | 65 (62 to 71, n=5) |
| fps_avg | 52.6 (52.5 to 53.1, n=5) |
| frames | 340 (340 to 342, n=5) |
| frames_over_50ms | 6 (6 to 7, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 19.1 (18.3 to 21.4, n=5) |
| longtask_count | 2 (1 to 2, n=5) |
| longtask_max_ms | 268 (259 to 279, n=5) |
| longtask_sum_ms | 314 (267 to 320, n=5) |
| pct_frames_over_33ms | 3.2 (2.7 to 3.2, n=5) |
| playback_duration_ms | 6028 (6018 to 6033, n=5) |
| route_visible_rel_ms | 447 (399 to 473, n=5) |
| script_ms_per_frame | 3.37 (2.96 to 3.54, n=5) |
| script_ms_per_frame_bin_p95 | 7.97 (6.79 to 8.72, n=5) |
| switch_rel_ms | 3717 (3676 to 3752, n=5) |
| task_ms_per_frame | 6.51 (5.85 to 6.63, n=5) |
| task_ms_per_frame_bin_median | 4.88 (4.66 to 5.11, n=5) |
| task_ms_per_frame_bin_p95 | 13.14 (12.12 to 13.68, n=5) |
| window_ms | 6459 (6418 to 6477, n=5) |
| cold_map_ready_ms (context) | 1502 (1402 to 1559, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 393 (362 to 468, n=5) |
| first.longtask_count_pm1s | 6 (6 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 797 (752 to 901, n=5) |
| revisit.floor_change_to_first_frame_ms | 67 (51 to 67, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1520 (1419 to 1564, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

