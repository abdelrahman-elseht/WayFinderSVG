# D2 compare: baseline (a84e865, build h70-...) vs after (same harness, 5 interleaved runs, 3x CPU, real GPU)

Cells: median (min-max). Baseline from measure-3x/baseline.json; after from after.json.

| Metric | baseline | after |
|---|---|---|
| S3 first: change to first frame (<=390) | 1164 (1141-1220) | 462 (401-501) |
| S3 first: long-task sum +-1s (<=260) | 790 (689-823) | 780 (742-843) |
| S3 first: long-task count +-1s | 5 (5-6) | 6 (6-7) |
| S4 revisit first frame | 103 (94-108) | 99 (89-101) |
| S2 longest task (<=150) | 444 (418-465) | 265 (255-349) |
| S2 long-task sum (<=280) | 842 (790-872) | 585 (464-634) |
| S2 frames over 50ms (<=2) | 7 (7-8) | 7 (6-7) |
| S2 switch to first frame (<=150) | 441 (397-447) | 379 (371-412) |
| S5 cross-floor choice to route visible (<=220) | 659 (623-687) | 482 (455-522) |
| S2 task ms/frame | 8.18 (7.35-8.38) | 7.46 (6.82-8.14) |
| S5 same-floor tap to route visible | 1228 (1190-1281) | 806 (766-825) |
| S1 frames over 50ms | 1 (1-2) | 0 (0-0) |
| S1 longest task | 52 (50-53) | 0 (0-0) |
| S1 task ms/frame | 5.22 (5.12-6.04) | 4.74 (4.48-5.19) |
| S1 fps | 58.3 (57.9-58.5) | 59.9 (59.4-60) |
| 4K S2 longest task | 435 (416-464) | 288 (264-307) |
| 4K S2 long-task sum | 816 (810-858) | 580 (555-622) |
| 4K S2 switch to first frame | 424 (403-433) | 373 (367-418) |
| 4K S2 choice to route visible | 592 (570-623) | 475 (450-492) |
| 4K S1 tap to route visible | 1257 (1227-1282) | 845 (803-874) |
| 4K S1 task ms/frame | 5.77 (5.74-5.88) | 5.55 (4.91-6.1) |
