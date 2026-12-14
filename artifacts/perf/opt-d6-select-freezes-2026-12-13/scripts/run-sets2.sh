#!/bin/bash
# Re-run of the D5 sets after the background warm-up delay (D3 sets from run-sets.sh are kept).
export TEMP='E:\tmp\waysvg' TMP='E:\tmp\waysvg' NODE_PATH=/f/projects/WaySvgOpt/node_modules
cd /f/projects/WaySvgOpt/artifacts/perf/opt-d5-route-worker-2026-12-13
B=F:/projects/WaySvgOpt/apps/web
node scripts/measure3x-d5.mjs --mode full --runs 5 --only 1080 --scen S1,S2,S34,S7,S8 --url http://127.0.0.1:3945/ --build-dir $B/.next-perf-3x-d5 --out-dir runs/d5 > runs-d5.log 2>&1
node scripts/measure3x-d5.mjs --mode full --runs 5 --only 1080 --scen S2,S34 --dwell 3000 --click-delay 2500 --url http://127.0.0.1:3945/ --build-dir $B/.next-perf-3x-d5 --out-dir runs/d5-dwell > runs-d5-dwell.log 2>&1
echo ALLDONE > runs-done.flag
