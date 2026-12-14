# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3944/
- Build ID: JJE74hln41GnRi6f69RWw (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3463 (3434 to 3483, n=5) |
| choice_to_route_visible_ms | 216 (197 to 242, n=5) |
| cpu_bins | 22 (22 to 22, n=5) |
| floor_switch_to_first_frame_ms | 332 (319 to 350, n=5) |
| fps_avg | 56.1 (55.4 to 56.2, n=5) |
| frames | 349 (347 to 350, n=5) |
| frames_over_50ms | 4 (4 to 5, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 17.3 (17.2 to 17.6, n=5) |
| longtask_count | 3 (3 to 3, n=5) |
| longtask_max_ms | 142 (139 to 155, n=5) |
| longtask_sum_ms | 290 (274 to 313, n=5) |
| pct_frames_over_33ms | 2 (2 to 2, n=5) |
| playback_duration_ms | 6022 (6013 to 6028, n=5) |
| route_visible_rel_ms | 216 (197 to 242, n=5) |
| script_ms_per_frame | 2.68 (2.66 to 2.84, n=5) |
| script_ms_per_frame_bin_p95 | 6.25 (4.05 to 7.35, n=5) |
| switch_rel_ms | 3463 (3434 to 3483, n=5) |
| task_ms_per_frame | 5.63 (5.62 to 6.02, n=5) |
| task_ms_per_frame_bin_median | 3.86 (3.79 to 4.25, n=5) |
| task_ms_per_frame_bin_p95 | 12.25 (10.78 to 14, n=5) |
| window_ms | 6212 (6203 to 6247, n=5) |
| cold_map_ready_ms (context) | 1553 (1441 to 1575, n=5) |

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 104 (102 to 119, n=5) |
| first.longtask_count_pm1s | 0 (0 to 0, n=5) |
| first.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| revisit.floor_change_to_first_frame_ms | 52 (49 to 65, n=5) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=5) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=5) |
| cold_map_ready_ms (context) | 1545 (1461 to 1618, n=5) |

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

not measured

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

