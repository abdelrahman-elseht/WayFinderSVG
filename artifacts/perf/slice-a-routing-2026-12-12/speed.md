# Slice A: findRoute speed (before = reconstructed old code, after = current code)

Same 15356 cases (ROUTE_CROSS_STRIDE=3). Wall-clock per findRoute call inside vitest, Node 22, run at BelowNormal priority while other agents used the CPU, so after-numbers are conservative. Source: parity-before.json / parity-after.json (findRouteStats).

| group | pairs | before median ms | before p95 ms | after median ms | after p95 ms | median speedup | p95 speedup |
|---|---|---|---|---|---|---|---|
| single-GF | 5618 | 12.304 | 17.995 | 0.910 | 1.441 | 13.5x | 12.5x |
| single-01 | 5202 | 34.316 | 54.393 | 2.341 | 3.084 | 14.7x | 17.6x |
| single-02 | 968 | 57.215 | 80.305 | 1.342 | 1.820 | 42.6x | 44.1x |
| cross | 3568 | 72.906 | 111.220 | 4.644 | 5.299 | 15.7x | 21.0x |
Parity: results map (status, distance, route hash, smoothed-route hash) identical for all 15356 keys between parity-before.json and parity-after.json (0 differences). The harness compare pass result is in parity-report.json.

Extras (bench-extras-before.json vs bench-extras-after.json, 15 runs each, median ms): smoother creation GF 62.1 to 23.4, 01 91.9 to 30.7, 02 32.4 to 1.0; cold first route GF 108.8 to 14.9, 01 109.5 to 11.3, 02 164.1 to 50.0.
