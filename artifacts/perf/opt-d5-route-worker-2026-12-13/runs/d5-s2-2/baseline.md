# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3945/
- Build ID: lLsNFwItT1esBqT1mtUcz (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3698 (3677 to 3771, n=5) |
| choice_to_route_visible_ms | 458 (433 to 531, n=5) |
| cpu_bins | 22 (22 to 22, n=5) |
| floor_switch_to_first_frame_ms | 346 (340 to 349, n=5) |
| fps_avg | 53.4 (52.7 to 54, n=5) |
| frames | 345 (345 to 348, n=5) |
| frames_over_50ms | 7 (6 to 8, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 17.8 (17.5 to 19.4, n=5) |
| longtask_count | 3 (3 to 4, n=5) |
| longtask_max_ms | 273 (255 to 315, n=5) |
| longtask_sum_ms | 504 (477 to 620, n=5) |
| pct_frames_over_33ms | 2.9 (2.6 to 3.8, n=5) |
| playback_duration_ms | 6027 (6014 to 6029, n=5) |
| route_visible_rel_ms | 458 (433 to 531, n=5) |
| script_ms_per_frame | 3.93 (3.29 to 4.23, n=5) |
| script_ms_per_frame_bin_p95 | 10.03 (6.85 to 11.74, n=5) |
| switch_rel_ms | 3698 (3677 to 3771, n=5) |
| task_ms_per_frame | 7.24 (6.42 to 7.57, n=5) |
| task_ms_per_frame_bin_median | 4.26 (3.8 to 4.42, n=5) |
| task_ms_per_frame_bin_p95 | 16.93 (16.47 to 20.62, n=5) |
| window_ms | 6463 (6423 to 6532, n=5) |
| cold_map_ready_ms (context) | 1526 (1439 to 1559, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

not measured

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

