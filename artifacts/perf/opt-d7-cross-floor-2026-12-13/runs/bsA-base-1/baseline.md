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
| choice_to_floor_switch_ms | 3725 (3647 to 3743, n=5) |
| choice_to_route_visible_ms | 443 (381 to 465, n=5) |
| cpu_bins | 22 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 65 (62 to 67, n=5) |
| fps_avg | 52.7 (52.4 to 52.9, n=5) |
| frames | 340 (339 to 343, n=5) |
| frames_over_50ms | 7 (6 to 7, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 19.5 (17.7 to 21.7, n=5) |
| longtask_count | 2 (1 to 2, n=5) |
| longtask_max_ms | 270 (255 to 279, n=5) |
| longtask_sum_ms | 320 (255 to 328, n=5) |
| pct_frames_over_33ms | 2.9 (2.1 to 3.2, n=5) |
| playback_duration_ms | 6027 (6021 to 6035, n=5) |
| route_visible_rel_ms | 443 (381 to 465, n=5) |
| script_ms_per_frame | 3.43 (2.68 to 3.74, n=5) |
| script_ms_per_frame_bin_p95 | 8.08 (7.26 to 8.34, n=5) |
| switch_rel_ms | 3725 (3647 to 3743, n=5) |
| task_ms_per_frame | 6.59 (5.78 to 6.82, n=5) |
| task_ms_per_frame_bin_median | 4.95 (4.69 to 5.19, n=5) |
| task_ms_per_frame_bin_p95 | 12.58 (12.43 to 13.94, n=5) |
| window_ms | 6450 (6393 to 6489, n=5) |
| cold_map_ready_ms (context) | 1478 (1396 to 1558, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 411 (393 to 488, n=5) |
| first.longtask_count_pm1s | 7 (6 to 8, n=5) |
| first.longtask_sum_pm1s_ms | 828 (746 to 889, n=5) |
| revisit.floor_change_to_first_frame_ms | 66 (53 to 66, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1517 (1444 to 1636, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

