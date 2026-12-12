# Baseline measurement (2026-12-12)

- URL: http://127.0.0.1:3900/
- Build: PfqWcy2F7uaW1JAwopk1y
- Browser: 153.0.8010.12
- Node v22.23.2, Playwright 1.63.0
- Plans: unthrottled-1920x1080 (1920x1080 DPR 1, no CPU throttle, localhost with no network throttle, cache off, runs 1)
- Metric medians across runs. Unthrottled and 4K rows have one run each, so the value is that run.

## Medians

| Metric | unthrottled-1920x1080 |
|---|---:|
| cold.dom_content_loaded_ms | 1767.8 |
| cold.fcp_ms | 1888 |
| cold.heap_total_mb | 13.06 |
| cold.heap_used_mb | 12.26 |
| cold.lcp_ms | 1940 |
| cold.load_event_ms | 1813.3 |
| cold.longtask_count_before_map_ready | 6 |
| cold.longtask_sum_ms | 1604 |
| cold.map_ready_ms | 3581.4 |
| cold.request_count | 23 |
| cold.tbt_fcp_to_map_ready_ms | 1280 |
| cold.tbt_navigation_to_map_ready_ms | 1304 |
| cold.transfer_bytes | 837807 |
| cold.transfer_mb | 0.8 |
| cold.ttfb_ms | 1561.9 |
| cross.choice_to_route_visible_ms | 322 |
| cross.floor_switch_latency_ms | 2317 |
| cross.floor_switch_window_fps_avg | 15.2 |
| cross.floor_switch_window_fps_min | 1.9 |
| cross.floor_switch_window_longtask_sum_ms | 528 |
| cross.heap_total_mb | 28.62 |
| cross.heap_used_mb | 27.32 |
| cross.playback_duration_ms | 6646 |
| cross.playback_fps_avg | 12.2 |
| cross.playback_fps_min | 1.6 |
| cross.playback_fps_p5 | 3.1 |
| cross.playback_frames_over_50ms | 51 |
| cross.playback_longtask_count | 2 |
| cross.playback_longtask_sum_ms | 528 |
| cross.transition_fps_avg | 12.2 |
| cross.transition_fps_min | 1.6 |
| cross.transition_fps_p5 | 3.9 |
| cross.transition_status_visible_ms | 6966 |
| interact.pan.drag_steps_end_x | 970 |
| interact.pan.fps_avg | 17.1 |
| interact.pan.fps_min | 7 |
| interact.pan.fps_p5 | 7.4 |
| interact.pan.frames | 99 |
| interact.pan.frames_over_50ms | 66 |
| interact.pan.longtasks_count | 0 |
| interact.pan.longtasks_sum_ms | 0 |
| interact.pan.window_ms | 5746 |
| interact.zoom.fps_avg | 58.7 |
| interact.zoom.fps_min | 14.3 |
| interact.zoom.fps_p5 | 53.5 |
| interact.zoom.frames | 291 |
| interact.zoom.frames_over_50ms | 1 |
| interact.zoom.longtasks_count | 0 |
| interact.zoom.longtasks_sum_ms | 0 |
| interact.zoom.wheel_events | 37 |
| interact.zoom.window_ms | 5012 |
| route.heap_total_mb | 21.62 |
| route.heap_used_mb | 19.59 |
| route.playback_duration_ms | 1979 |
| route.playback_fps_avg | 18.2 |
| route.playback_fps_min | 3.1 |
| route.playback_fps_p5 | 5 |
| route.playback_frames | 37 |
| route.playback_frames_over_50ms | 9 |
| route.playback_longtask_count | 0 |
| route.playback_longtask_sum_ms | 0 |
| route.search_to_result_ms | 392 |
| route.tap_to_route_visible_ms | 944 |
| run | 1 |

## Errors and unmeasured scenarios

- none

## Top 10 resources by transfer size (cold load, first run of each condition)

### unthrottled-1920x1080

| # | URL | type | bytes |
|---|---|---|---:|
| 1 | http://127.0.0.1:3900/_next/static/chunks/0eoo_l3my_nwp.js | Script | 245903 |
| 2 | http://127.0.0.1:3900/maps/B03/GF/master.svg?v=96108092be9fe309 | Image | 196108 |
| 3 | http://127.0.0.1:3900/_next/static/chunks/34wvn5zw0a69w.js | Script | 65056 |
| 4 | http://127.0.0.1:3900/_next/static/media/noto-sans-arabic-arabic-400-normal.3lnpfdatzd3y2.woff2 | Font | 49140 |
| 5 | http://127.0.0.1:3900/ | Document | 45262 |
| 6 | http://127.0.0.1:3900/_next/static/chunks/3ewp08ebnb49j.js | Script | 44529 |
| 7 | http://127.0.0.1:3900/_next/static/media/inter-latin-600-normal.2dov6rjg62vru.woff2 | Font | 24752 |
| 8 | http://127.0.0.1:3900/_next/static/media/inter-latin-700-normal.4421omqeymgmp.woff2 | Font | 24656 |
| 9 | http://127.0.0.1:3900/_next/static/media/inter-latin-500-normal.1d14jwmkqqa0f.woff2 | Font | 24572 |
| 10 | http://127.0.0.1:3900/_next/static/media/inter-latin-400-normal.2qdljeg3s-lsl.woff2 | Font | 23964 |

## JS bundles (apps/web/.next/static/chunks, chunks over 30 KB)

Total raw 1733722 bytes, total gzip 499696 bytes (zlib default (6)).

| File | raw bytes | gzip bytes |
|---|---:|---:|
| 0eoo_l3my_nwp.js | 923768 | 245318 |
| 34wvn5zw0a69w.js | 204596 | 64619 |
| 3ewp08ebnb49j.js | 162205 | 44107 |
| 0cz1d0mv5g_q7.js | 112594 | 39627 |
| 2hac5qpp4di2_.js | 82295 | 25234 |
| 15f_xc-un4wpc.js | 48087 | 15470 |
| 0vr5g0e6seqs3.js | 48063 | 16347 |
| 20_nbvuywxr06.js | 46717 | 15693 |
| 2e1jr7t2c6ivu.js | 31335 | 8438 |

