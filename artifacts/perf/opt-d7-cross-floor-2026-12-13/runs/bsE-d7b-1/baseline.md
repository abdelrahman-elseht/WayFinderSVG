# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3951/
- Build ID: L59n-fDrhK3uol-CZu9UK (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3705 (3677 to 3722, n=5) |
| choice_to_route_visible_ms | 425 (401 to 440, n=5) |
| cpu_bins | 22 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 81 (78 to 88, n=5) |
| fps_avg | 52.7 (52.1 to 53.1, n=5) |
| frames | 340 (336 to 343, n=5) |
| frames_over_50ms | 7 (6 to 7, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 18.8 (17.5 to 23, n=5) |
| longtask_count | 2 (2 to 3, n=5) |
| longtask_max_ms | 269 (262 to 300, n=5) |
| longtask_sum_ms | 321 (313 to 411, n=5) |
| pct_frames_over_33ms | 3 (2.6 to 3.9, n=5) |
| playback_duration_ms | 6032 (6021 to 6048, n=5) |
| route_visible_rel_ms | 425 (401 to 440, n=5) |
| script_ms_per_frame | 3.12 (2.92 to 3.57, n=5) |
| script_ms_per_frame_bin_p95 | 8.13 (6.55 to 9.41, n=5) |
| switch_rel_ms | 3705 (3677 to 3722, n=5) |
| task_ms_per_frame | 6.13 (5.7 to 6.52, n=5) |
| task_ms_per_frame_bin_median | 4.66 (4.39 to 4.93, n=5) |
| task_ms_per_frame_bin_p95 | 12.98 (11.55 to 15.65, n=5) |
| window_ms | 6439 (6431 to 6458, n=5) |
| cold_map_ready_ms (context) | 1456 (1350 to 5297, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 334 (317 to 386, n=5) |
| first.longtask_count_pm1s | 6 (5 to 6, n=5) |
| first.longtask_sum_pm1s_ms | 710 (632 to 763, n=5) |
| revisit.floor_change_to_first_frame_ms | 51 (49 to 68, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1433 (1371 to 1514, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

