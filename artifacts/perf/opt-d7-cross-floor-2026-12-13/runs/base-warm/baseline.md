# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3948/
- Build ID: lwAuOogs0Vq-p3q3NfhWf (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome persistent-profile (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 6, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| cpu_bins | 6 (6 to 6, n=6) |
| fps_avg | 59.5 (58.5 to 59.6, n=6) |
| frames | 117 (115 to 117, n=6) |
| frames_over_50ms | 0 (0 to 1, n=6) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=6) |
| interval_p95_ms | 18.75 (18.5 to 19.1, n=6) |
| longtask_count | 0 (0 to 0, n=6) |
| longtask_max_ms | 0 (0 to 0, n=6) |
| longtask_sum_ms | 0 (0 to 0, n=6) |
| pct_frames_over_33ms | 0.9 (0.9 to 1.8, n=6) |
| playback_duration_ms | 1948.5 (1943 to 1951, n=6) |
| script_ms_per_frame | 2.24 (2.05 to 2.3, n=6) |
| script_ms_per_frame_bin_p95 | 2.41 (2.14 to 2.56, n=6) |
| tap_to_route_visible_ms | 963 (870 to 1017, n=6) |
| task_ms_per_frame | 6 (5.52 to 6.14, n=6) |
| task_ms_per_frame_bin_median | 5.92 (5.48 to 6.04, n=6) |
| task_ms_per_frame_bin_p95 | 6.37 (5.53 to 6.46, n=6) |
| window_ms | 1948.5 (1943 to 1951, n=6) |
| cold_map_ready_ms (context) | 1033 (971 to 1462, n=6) |

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3687 (3671 to 3714, n=6) |
| choice_to_route_visible_ms | 409.5 (394 to 443, n=6) |
| cpu_bins | 22 (22 to 22, n=6) |
| floor_switch_to_first_frame_ms | 64 (60 to 81, n=6) |
| fps_avg | 56.2 (55.8 to 56.6, n=6) |
| frames | 362 (359 to 364, n=6) |
| frames_over_50ms | 2.5 (2 to 5, n=6) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=6) |
| interval_p95_ms | 18.1 (17.6 to 20.3, n=6) |
| longtask_count | 1 (1 to 2, n=6) |
| longtask_max_ms | 265 (259 to 276, n=6) |
| longtask_sum_ms | 270 (259 to 330, n=6) |
| pct_frames_over_33ms | 2.2 (1.7 to 3.1, n=6) |
| playback_duration_ms | 6024.5 (6017 to 6042, n=6) |
| route_visible_rel_ms | 409.5 (394 to 443, n=6) |
| script_ms_per_frame | 3.22 (2.94 to 3.48, n=6) |
| script_ms_per_frame_bin_p95 | 6.62 (5.69 to 11.26, n=6) |
| switch_rel_ms | 3687 (3671 to 3714, n=6) |
| task_ms_per_frame | 6.33 (5.9 to 6.62, n=6) |
| task_ms_per_frame_bin_median | 4.91 (4.81 to 5.13, n=6) |
| task_ms_per_frame_bin_p95 | 10.96 (8.52 to 15.71, n=6) |
| window_ms | 6429.5 (6402 to 6447, n=6) |
| cold_map_ready_ms (context) | 1004 (979 to 1116, n=6) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 341.5 (316 to 457, n=6) |
| first.longtask_count_pm1s | 5 (4 to 5, n=6) |
| first.longtask_sum_pm1s_ms | 474.5 (409 to 493, n=6) |
| revisit.floor_change_to_first_frame_ms | 52.5 (50 to 67, n=6) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=6) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=6) |
| cold_map_ready_ms (context) | 1022.5 (989 to 1083, n=6) |

## S7 same-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| select_longtask_count | 1 (1 to 1, n=6) |
| select_longtask_max_ms | 71 (65 to 75, n=6) |
| tap_to_route_visible_ms | 185 (159 to 193, n=6) |
| cold_map_ready_ms (context) | 1023 (987 to 1048, n=6) |

## S8 cross-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_route_visible_ms | 216.5 (195 to 224, n=6) |
| dialog_longtask_count | 0 (0 to 0, n=6) |
| dialog_longtask_max_ms | 0 (0 to 0, n=6) |
| go_to_dialog_ms | 109.5 (106 to 138, n=6) |
| select_longtask_count | 1 (1 to 1, n=6) |
| select_longtask_max_ms | 62.5 (58 to 68, n=6) |
| tap_to_route_visible_ms | 328 (304 to 355, n=6) |
| cold_map_ready_ms (context) | 1018.5 (989 to 1071, n=6) |

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

