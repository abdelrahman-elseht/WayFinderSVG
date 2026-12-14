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
| choice_to_floor_switch_ms | 3714 (3679 to 3743, n=5) |
| choice_to_route_visible_ms | 477 (442 to 501, n=5) |
| cpu_bins | 22 (22 to 22, n=5) |
| floor_switch_to_first_frame_ms | 347 (333 to 373, n=5) |
| fps_avg | 54 (53.4 to 54.1, n=5) |
| frames | 350 (346 to 350, n=5) |
| frames_over_50ms | 5 (5 to 6, n=5) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=5) |
| interval_p95_ms | 17.4 (17.3 to 19.3, n=5) |
| longtask_count | 3 (3 to 4, n=5) |
| longtask_max_ms | 265 (261 to 280, n=5) |
| longtask_sum_ms | 509 (503 to 588, n=5) |
| pct_frames_over_33ms | 2.3 (2 to 2.9, n=5) |
| playback_duration_ms | 6021 (6013 to 6030, n=5) |
| route_visible_rel_ms | 477 (442 to 501, n=5) |
| script_ms_per_frame | 3.34 (3.26 to 3.75, n=5) |
| script_ms_per_frame_bin_p95 | 7.41 (6.1 to 10.35, n=5) |
| switch_rel_ms | 3714 (3679 to 3743, n=5) |
| task_ms_per_frame | 6.5 (6.3 to 7.06, n=5) |
| task_ms_per_frame_bin_median | 4.17 (3.78 to 4.36, n=5) |
| task_ms_per_frame_bin_p95 | 15.58 (14.98 to 17.8, n=5) |
| window_ms | 6479 (6442 to 6494, n=5) |
| cold_map_ready_ms (context) | 1484 (1409 to 1578, n=5) |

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

