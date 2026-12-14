# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3951/
- Build ID: UFtvu5hzTuTOGxOlDI_yD (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3693 (3634 to 3731, n=5) |
| choice_to_route_visible_ms | 415 (361 to 452, n=5) |
| cpu_bins | 22 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 84 (78 to 88, n=5) |
| fps_avg | 52.8 (51.7 to 53.6, n=5) |
| frames | 341 (335 to 343, n=5) |
| frames_over_50ms | 6 (5 to 8, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 19 (17.5 to 19.7, n=5) |
| longtask_count | 2 (1 to 2, n=5) |
| longtask_max_ms | 258 (181 to 302, n=5) |
| longtask_sum_ms | 305 (235 to 373, n=5) |
| pct_frames_over_33ms | 2.9 (2.6 to 3.3, n=5) |
| playback_duration_ms | 6029 (6025 to 6034, n=5) |
| route_visible_rel_ms | 415 (361 to 452, n=5) |
| script_ms_per_frame | 3.28 (2.98 to 3.65, n=5) |
| script_ms_per_frame_bin_p95 | 9.62 (8.82 to 10.69, n=5) |
| switch_rel_ms | 3693 (3634 to 3731, n=5) |
| task_ms_per_frame | 6.11 (5.92 to 6.69, n=5) |
| task_ms_per_frame_bin_median | 4.66 (4.6 to 4.95, n=5) |
| task_ms_per_frame_bin_p95 | 15.31 (12.23 to 16.03, n=5) |
| window_ms | 6434 (6376 to 6470, n=5) |
| cold_map_ready_ms (context) | 1488 (1395 to 5394, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 440 (341 to 490, n=5) |
| first.longtask_count_pm1s | 7 (6 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 830 (718 to 884, n=5) |
| revisit.floor_change_to_first_frame_ms | 67 (51 to 68, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1532 (1488 to 1554, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

