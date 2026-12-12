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

