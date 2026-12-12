# Baseline measurement (2026-12-12)

- URL: http://127.0.0.1:3900/
- Build: PfqWcy2F7uaW1JAwopk1y
- Browser: 153.0.8010.12
- Node v22.23.2, Playwright 1.63.0
- Plans: throttled-1920x1080 (1920x1080 DPR 1, 6x CPU, localhost with no network throttle, cache off, runs 3); unthrottled-1920x1080 (1920x1080 DPR 1, no CPU throttle, localhost with no network throttle, cache off, runs 1); throttled-4k-3840x2160 (3840x2160 DPR 1, 6x CPU, localhost with no network throttle, cache off, runs 1)
- Metric medians across runs. Unthrottled and 4K rows have one run each, so the value is that run.

## Medians

| Metric | throttled-1920x1080 | unthrottled-1920x1080 | throttled-4k-3840x2160 |
|---|---:|---:|---:|
| cold.dom_content_loaded_ms | 3423.2 | 2347.7 | 4917.4 |
| cold.fcp_ms | 2664 | 2224 | 3644 |
| cold.heap_total_mb | 13.06 | 13.06 | 13.56 |
| cold.heap_used_mb | 12.28 | 12.27 | 12.37 |
| cold.lcp_ms | 3268 | 2380 | 4428 |
| cold.load_event_ms | 3424 | 2404.9 | 4918.1 |
| cold.longtask_count_before_map_ready | 14 | 5 | 15 |
| cold.longtask_sum_ms | 3267 | 892 | 3822 |
| cold.map_ready_ms | 7189.6 | 3553.9 | 9147 |
| cold.request_count | 23 | 23 | 23 |
| cold.tbt_fcp_to_map_ready_ms | 2567 | 597 | 3072 |
| cold.tbt_navigation_to_map_ready_ms | 2567 | 642 | 3072 |
| cold.transfer_bytes | 837807 | 837807 | 837807 |
| cold.transfer_mb | 0.8 | 0.8 | 0.8 |
| cold.ttfb_ms | 1637.4 | 2100.7 | 2146.2 |
| cross.choice_to_route_visible_ms | 2289 | 425 | not measured |
| cross.floor_switch_latency_ms | 5697 | 2323 | not measured |
| cross.floor_switch_window_fps_avg | 5.4 | 10.2 | not measured |
| cross.floor_switch_window_fps_min | 1.7 | 1.9 | not measured |
| cross.floor_switch_window_longtask_sum_ms | 1338 | 852 | not measured |
| cross.heap_total_mb | 28.12 | 29.12 | not measured |
| cross.heap_used_mb | 27.15 | 27.27 | not measured |
| cross.playback_duration_ms | 6132 | 6482 | not measured |
| cross.playback_fps_avg | 8.7 | 9.3 | not measured |
| cross.playback_fps_min | 0.4 | 1.1 | not measured |
| cross.playback_fps_p5 | 3.8 | 1.9 | not measured |
| cross.playback_frames_over_50ms | 16 | 26 | not measured |
| cross.playback_longtask_count | 17 | 4 | not measured |
| cross.playback_longtask_sum_ms | 5126 | 852 | not measured |
| cross.transition_fps_avg | 7.5 | 9.3 | not measured |
| cross.transition_fps_min | 0.4 | 1.1 | not measured |
| cross.transition_fps_p5 | 2.1 | 1.9 | not measured |
| cross.transition_status_visible_ms | 7830 | 6784 | not measured |
| interact.pan.drag_steps_end_x | 970 | 1330 | not measured |
| interact.pan.fps_avg | 30.5 | 15.3 | not measured |
| interact.pan.fps_min | 4.7 | 5.6 | not measured |
| interact.pan.fps_p5 | 10 | 6.2 | not measured |
| interact.pan.frames | 189 | 80 | not measured |
| interact.pan.frames_over_50ms | 25 | 49 | not measured |
| interact.pan.longtasks_count | 20 | 0 | not measured |
| interact.pan.longtasks_sum_ms | 1563 | 0 | not measured |
| interact.pan.window_ms | 5969 | 5170 | not measured |
| interact.zoom.fps_avg | 48.1 | 57.8 | not measured |
| interact.zoom.fps_min | 6.7 | 13 | not measured |
| interact.zoom.fps_p5 | 23.5 | 55.2 | not measured |
| interact.zoom.frames | 241 | 290 | not measured |
| interact.zoom.frames_over_50ms | 10 | 4 | not measured |
| interact.zoom.longtasks_count | 10 | 0 | not measured |
| interact.zoom.longtasks_sum_ms | 660 | 0 | not measured |
| interact.zoom.wheel_events | 35 | 36 | not measured |
| interact.zoom.window_ms | 5089 | 5074 | not measured |
| route.heap_total_mb | 21.62 | 21.12 | 21.12 |
| route.heap_used_mb | 19.54 | 19.63 | 19.27 |
| route.playback_duration_ms | 2241 | 2012 | 2092 |
| route.playback_fps_avg | 17.4 | 21.4 | 11.5 |
| route.playback_fps_min | 4.5 | 4.8 | 3.7 |
| route.playback_fps_p5 | 7.6 | 9.9 | 4.6 |
| route.playback_frames | 40 | 44 | 25 |
| route.playback_frames_over_50ms | 19 | 19 | 13 |
| route.playback_longtask_count | 16 | 0 | 9 |
| route.playback_longtask_sum_ms | 1214 | 0 | 940 |
| route.search_to_result_ms | 1027 | 447 | 1789 |
| route.tap_to_route_visible_ms | 3340 | 1157 | 3820 |
| run | 2 | 1 | 1 |

## Errors and unmeasured scenarios

- none

## Top 10 resources by transfer size (cold load, first run of each condition)

### throttled-1920x1080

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

### throttled-4k-3840x2160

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

## Trace summary (scenario 3, search to route playback, 6x CPU, traced run)

- Traced run is not in the medians. Tracing adds overhead, so absolute times are inflated.
- Main thread: Renderer / CrRendererMain. Total self time 9780.3 ms.

### Main-thread buckets (self time)

| Bucket | self ms | % |
|---|---:|---:|
| scripting | 6475 | 66.2 |
| other | 2014.2 | 20.6 |
| paint/composite | 1215.6 | 12.4 |
| style/layout | 75.1 | 0.8 |
| loading/parse | 0.4 | 0 |

### Top 15 activities on main thread (bottom-up, self time)

| # | Activity | bucket | self ms | % |
|---|---|---|---:|---:|
| 1 | FunctionCall | scripting | 3932.8 | 40.2 |
| 2 | V8.InvokeApiInterruptCallbacks | scripting | 1161.8 | 11.9 |
| 3 | PaintArtifactCompositor::Update | paint/composite | 491 | 5 |
| 4 | DecodedDataDocumentParser::AppendBytes | paint/composite | 409 | 4.2 |
| 5 | Receive mojo message | other | 380.6 | 3.9 |
| 6 | V8.GC_MC_MARK_EMBEDDER_TRACING | scripting | 285.4 | 2.9 |
| 7 | V8.HandleInterrupts | scripting | 258.9 | 2.6 |
| 8 | Document::recalcStyle | other | 231 | 2.4 |
| 9 | ThreadControllerImpl::RunTask | other | 228.3 | 2.3 |
| 10 | Paint | paint/composite | 225.5 | 2.3 |
| 11 | LocalFrameView::performLayout | other | 169.2 | 1.7 |
| 12 | RunMicrotasks | scripting | 160.5 | 1.6 |
| 13 | RunTask | scripting | 98 | 1 |
| 14 | MessagePort::Accept | other | 80.4 | 0.8 |
| 15 | Blink.PrePaint.UpdateTime | other | 70.6 | 0.7 |

### Top 15 JavaScript functions by self time (sampled CPU profile, 8551.8 ms sampled)

| # | Function @ file:line | self ms | % |
|---|---|---:|---:|
| 1 | (program) @ (native):0 | 3327.8 | 38.9 |
| 2 | (garbage collector) @ (native):0 | 768.7 | 9 |
| 3 | (anonymous) @ chunks/20_nbvuywxr06.js:1 | 558.6 | 6.5 |
| 4 | (idle) @ (native):0 | 191.4 | 2.2 |
| 5 | (anonymous) @ chunks/0eoo_l3my_nwp.js:446 | 143.4 | 1.7 |
| 6 | requestAnimationFrame @ (native):0 | 126.7 | 1.5 |
| 7 | (anonymous) @ chunks/0eoo_l3my_nwp.js:688 | 122.1 | 1.4 |
| 8 | (anonymous) @ chunks/0vr5g0e6seqs3.js:1 | 109.4 | 1.3 |
| 9 | (anonymous) @ chunks/0eoo_l3my_nwp.js:1 | 91.9 | 1.1 |
| 10 | d @ chunks/20_nbvuywxr06.js:1 | 89.8 | 1.1 |
| 11 | commitUpdate @ chunks/0eoo_l3my_nwp.js:688 | 87.9 | 1 |
| 12 | (anonymous) @ chunks/34wvn5zw0a69w.js:1 | 84.7 | 1 |
| 13 | (anonymous) @ chunks/0eoo_l3my_nwp.js:684 | 60.5 | 0.7 |
| 14 | (anonymous) @ (native):0 | 56.7 | 0.7 |
| 15 | equ @ chunks/0eoo_l3my_nwp.js:677 | 54.7 | 0.6 |

### Top 10 JS files by self time

| # | File | self ms | % |
|---|---|---:|---:|
| 1 | (native or inline) | 5066.7 | 59.2 |
| 2 | chunks/0eoo_l3my_nwp.js | 1898.1 | 22.2 |
| 3 | chunks/20_nbvuywxr06.js | 843.8 | 9.9 |
| 4 | chunks/34wvn5zw0a69w.js | 506.8 | 5.9 |
| 5 | chunks/0vr5g0e6seqs3.js | 151 | 1.8 |
| 6 | chunks/2e1jr7t2c6ivu.js | 54.9 | 0.6 |
| 7 | chunks/turbopack-1z8tvvcl_vy6l.js | 30.6 | 0.4 |

### Other threads (GPU, raster, compositor, workers) busy time

| Process | Thread | busy ms | top events |
|---|---|---:|---|
| GPU Process | CrGpuMain | 2697.3 | GLContextEGL::MakeCurrent 1700.7ms; RasterDecoderImpl::DoEndRasterCHROMIUM::Flush 521ms; RasterDecoderImpl::DoRasterCHROMIUM::Deserializing 148.7ms |
| Renderer | ThreadPoolForegroundWorker | 918.9 | ThreadPool_RunTask 587.8ms; TaskGraphRunner::RunTask 106.4ms; RasterImplementation::RasterCHROMIUM 97.5ms |
| Renderer | Compositor | 369.5 | ThreadControllerImpl::RunTask 106.1ms; Graphics.Pipeline 82.1ms; RunTask 64.8ms |
| Renderer | ThreadPoolForegroundWorker | 288.2 | ThreadPool_RunTask 163.5ms; V8.GC_SCAVENGER_BACKGROUND_SCAVENGE_PARALLEL 37.4ms; V8.GC_MC_BACKGROUND_EVACUATE_COPY 35.7ms |
| GPU Process | ThreadPoolForegroundWorker | 242.1 | ANGLEPlatformImpl::RunWorkerTask 241.8ms; ThreadPool_RunTask 0.3ms |
| Renderer | ThreadPoolForegroundWorker | 185.8 | ThreadPool_RunTask 72.3ms; V8.GC_MC_BACKGROUND_MARKING 46ms; V8.GC_SCAVENGER_BACKGROUND_SCAVENGE_PARALLEL 44.6ms |
| GPU Process | VizCompositorThread | 166.8 | Graphics.Pipeline 55.7ms; ThreadControllerImpl::RunTask 18.5ms; DirectRenderer::DrawRenderPass 16.9ms |
| Browser | ThreadPoolForegroundWorker | 158.9 | ThreadPool_RunTask 158.9ms |
| Browser | CrBrowserMain | 127.7 | ThreadControllerImpl::RunTask 65ms; RunTask 44.8ms; SimpleWatcher::OnHandleReady 9.9ms |
| Browser | ThreadPoolForegroundWorker | 119.9 | ThreadPool_RunTask 119.9ms |
| Renderer | ThreadPoolForegroundWorker | 115.6 | V8.GC_SCAVENGER_BACKGROUND_SCAVENGE_PARALLEL 44.3ms; V8.GC_MC_BACKGROUND_MARKING 32.1ms; ThreadPool_RunTask 22ms |
| Renderer | ThreadPoolForegroundWorker | 102.8 | V8.GC_SCAVENGER_BACKGROUND_SCAVENGE_PARALLEL 40ms; V8.GC_MC_BACKGROUND_MARKING 38.3ms; ThreadPool_RunTask 11.7ms |
| Renderer | ThreadPoolForegroundWorker | 102.1 | ThreadPool_RunTask 31.1ms; V8.GC_SCAVENGER_BACKGROUND_SCAVENGE_PARALLEL 29.9ms; TaskGraphRunner::RunTask 20.1ms |
| Renderer | ThreadPoolForegroundWorker | 101 | V8.GC_SCAVENGER_BACKGROUND_SCAVENGE_PARALLEL 38.7ms; ThreadPool_RunTask 25.8ms; V8.GC_MC_BACKGROUND_MARKING 20.4ms |
| Browser | PerfettoTrace | 60.7 | RunTask 42.3ms; Receive mojo message 16.7ms; ThreadControllerImpl::RunTask 0.9ms |


