# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3951/
- Build ID: CpY-21QyO4tKznnkzLnmm (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3659 (3650 to 3723, n=5) |
| choice_to_route_visible_ms | 425 (409 to 482, n=5) |
| cpu_bins | 22 (22 to 22, n=5) |
| floor_switch_to_first_frame_ms | 116 (109 to 138, n=5) |
| fps_avg | 52.7 (52.1 to 53, n=5) |
| frames | 341 (339 to 341, n=5) |
| frames_over_50ms | 6 (4 to 7, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 21 (17.9 to 23.5, n=5) |
| longtask_count | 1 (1 to 2, n=5) |
| longtask_max_ms | 265 (260 to 312, n=5) |
| longtask_sum_ms | 265 (260 to 386, n=5) |
| pct_frames_over_33ms | 2.9 (2.6 to 3.6, n=5) |
| playback_duration_ms | 6027 (6016 to 6042, n=5) |
| route_visible_rel_ms | 425 (409 to 482, n=5) |
| script_ms_per_frame | 3.52 (3.11 to 3.99, n=5) |
| script_ms_per_frame_bin_p95 | 9.98 (7.58 to 11.12, n=5) |
| switch_rel_ms | 3659 (3650 to 3723, n=5) |
| task_ms_per_frame | 6.68 (6.27 to 7.14, n=5) |
| task_ms_per_frame_bin_median | 5.02 (5.01 to 5.13, n=5) |
| task_ms_per_frame_bin_p95 | 14.35 (11.46 to 16.44, n=5) |
| window_ms | 6450 (6416 to 6487, n=5) |
| cold_map_ready_ms (context) | 1555 (1490 to 1563, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 429 (386 to 463, n=5) |
| first.longtask_count_pm1s | 6 (6 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 803 (755 to 833, n=5) |
| revisit.floor_change_to_first_frame_ms | 65 (50 to 67, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1512 (1465 to 1557, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

