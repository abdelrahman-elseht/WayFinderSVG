#!/bin/bash
export TEMP='E:\tmp\waysvg' TMP='E:\tmp\waysvg' NODE_PATH=/f/projects/WaySvgOpt/node_modules
cd /f/projects/WaySvgOpt/artifacts/perf/opt-d7-cross-floor-2026-12-13
for rep in 1 2 3; do for p in base:3948:.next-perf-d7-base d7:3950:.next-perf-d7; do IFS=: read L P D <<< "$p"
node scripts/measure3x-d7.mjs --mode full --only 1080 --url http://127.0.0.1:$P/ --build-dir F:/projects/WaySvgOpt/apps/web/$D --out-dir runs/ab-$L-$rep --runs 5 --scen S2,S34 > runs/ab-$L-$rep.log 2>&1; done; done
echo done > runs/ab-done.flag
