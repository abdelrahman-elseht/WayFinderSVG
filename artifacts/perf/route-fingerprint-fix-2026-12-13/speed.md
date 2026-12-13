# findRoute speed (first parity run, earlier heavier mixer; machine loaded by other agents, BelowNormal)
| group | before median ms | after median ms | speedup |
|---|---|---|---|
| single-GF | 12.30 | 2.98 | 4.1x |
| single-01 | 34.32 | 6.58 | 5.2x |
| single-02 | 57.21 | 3.35 | 17.1x |
| cross | 72.91 | 12.78 | 5.7x |
(Slice A measured 0.91 / 2.34 ms on a quieter machine.)
# Fingerprint cost (final mixer, interleaved old vs new, median ms per call, fingerprint-cost.json)
GF 0.891 -> 0.941, 01 2.296 -> 2.413, 02 1.321 -> 1.187.
