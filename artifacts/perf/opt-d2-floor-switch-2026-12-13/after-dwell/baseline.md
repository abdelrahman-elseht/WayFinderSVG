# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3942/
- Build ID: 2Ohahzb1B1iZKLi5d_Q0F (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| cpu_bins | 6 (6 to 6, n=5) |
| fps_avg | 59.9 (58.8 to 60.1, n=5) |
| frames | 118 (116 to 119, n=5) |
| frames_over_50ms | 0 (0 to 0, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 18.7 (18.4 to 19.6, n=5) |
| longtask_count | 0 (0 to 0, n=5) |
| longtask_max_ms | 0 (0 to 0, n=5) |
| longtask_sum_ms | 0 (0 to 0, n=5) |
| pct_frames_over_33ms | 0 (0 to 0.8, n=5) |
| playback_duration_ms | 1954 (1946 to 1981, n=5) |
| script_ms_per_frame | 2.48 (2.18 to 2.84, n=5) |
| script_ms_per_frame_bin_p95 | 2.64 (2.31 to 2.84, n=5) |
| tap_to_route_visible_ms | 819 (790 to 884, n=5) |
| task_ms_per_frame | 5.16 (4.54 to 5.53, n=5) |
| task_ms_per_frame_bin_median | 5.21 (4.33 to 5.37, n=5) |
| task_ms_per_frame_bin_p95 | 5.48 (4.79 to 5.95, n=5) |
| window_ms | 1954 (1946 to 1981, n=5) |
| cold_map_ready_ms (context) | 1522 (1443 to 1559, n=5) |

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3464 (3464 to 3473, n=5) |
| choice_to_route_visible_ms | 225 (201 to 232, n=5) |
| cpu_bins | 22 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 391 (375 to 408, n=5) |
| fps_avg | 55.6 (55.2 to 55.8, n=5) |
| frames | 347 (345 to 348, n=5) |
| frames_over_50ms | 6 (5 to 6, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 17.4 (17.3 to 17.5, n=5) |
| longtask_count | 3 (3 to 3, n=5) |
| longtask_max_ms | 152 (141 to 159, n=5) |
| longtask_sum_ms | 278 (272 to 293, n=5) |
| pct_frames_over_33ms | 1.7 (1.7 to 2, n=5) |
| playback_duration_ms | 6023 (6018 to 6024, n=5) |
| route_visible_rel_ms | 225 (201 to 232, n=5) |
| script_ms_per_frame | 3.34 (3.09 to 3.55, n=5) |
| script_ms_per_frame_bin_p95 | 4.63 (3.93 to 6.28, n=5) |
| switch_rel_ms | 3464 (3464 to 3473, n=5) |
| task_ms_per_frame | 6.54 (5.96 to 6.82, n=5) |
| task_ms_per_frame_bin_median | 5.02 (4.65 to 5.06, n=5) |
| task_ms_per_frame_bin_p95 | 9.49 (7.62 to 20.64, n=5) |
| window_ms | 6228 (6220 to 6230, n=5) |
| cold_map_ready_ms (context) | 1502 (1484 to 1547, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 166 (156 to 182, n=5) |
| first.longtask_count_pm1s | 0 (0 to 0, n=5) |
| first.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| revisit.floor_change_to_first_frame_ms | 101 (93 to 106, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1477 (1457 to 1569, n=5) |

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

