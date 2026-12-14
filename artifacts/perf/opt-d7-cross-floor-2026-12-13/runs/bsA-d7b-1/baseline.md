# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3951/
- Build ID: wPeOJ8VQu32ifgHeQ0KXa (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3726 (3680 to 3794, n=5) |
| choice_to_route_visible_ms | 480 (443 to 551, n=5) |
| cpu_bins | 23 (22 to 23, n=5) |
| floor_switch_to_first_frame_ms | 92 (88 to 97, n=5) |
| fps_avg | 52.5 (52.2 to 53.2, n=5) |
| frames | 342 (339 to 344, n=5) |
| frames_over_50ms | 5 (5 to 6, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 17.9 (17.7 to 21.5, n=5) |
| longtask_count | 2 (1 to 3, n=5) |
| longtask_max_ms | 271 (236 to 307, n=5) |
| longtask_sum_ms | 370 (262 to 422, n=5) |
| pct_frames_over_33ms | 2.9 (2.9 to 3.6, n=5) |
| playback_duration_ms | 6019 (6011 to 6028, n=5) |
| route_visible_rel_ms | 480 (443 to 551, n=5) |
| script_ms_per_frame | 3.45 (3.38 to 3.72, n=5) |
| script_ms_per_frame_bin_p95 | 8.37 (6.96 to 11.18, n=5) |
| switch_rel_ms | 3726 (3680 to 3794, n=5) |
| task_ms_per_frame | 6.48 (6.36 to 6.69, n=5) |
| task_ms_per_frame_bin_median | 4.77 (4.7 to 5.14, n=5) |
| task_ms_per_frame_bin_p95 | 14.18 (11.63 to 16.75, n=5) |
| window_ms | 6494 (6444 to 6560, n=5) |
| cold_map_ready_ms (context) | 1515 (1424 to 5345, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 380 (328 to 441, n=5) |
| first.longtask_count_pm1s | 7 (6 to 7, n=5) |
| first.longtask_sum_pm1s_ms | 815 (730 to 904, n=5) |
| revisit.floor_change_to_first_frame_ms | 51 (50 to 66, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1444 (1422 to 1539, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

