#!/bin/bash
# usage: ab-gen.sh <tag> <reps> <label:port:dist>...   interleaved S2,S34 runs, 5 runs each, flag runs/<tag>-done.flag
export TEMP='E:\tmp\waysvg' TMP='E:\tmp\waysvg' NODE_PATH=/f/projects/WaySvgOpt/node_modules
cd /f/projects/WaySvgOpt/artifacts/perf/opt-d7-cross-floor-2026-12-13
T=$1; R=$2; shift 2
for rep in $(seq 1 $R); do for p in "$@"; do IFS=: read L P D <<< "$p"
node scripts/measure3x-d7.mjs --mode full --only 1080 --url http://127.0.0.1:$P/ --build-dir F:/projects/WaySvgOpt/apps/web/$D --out-dir runs/$T-$L-$rep --runs 5 --scen S2,S34 > runs/$T-$L-$rep.log 2>&1; done; done
echo done > runs/$T-done.flag
