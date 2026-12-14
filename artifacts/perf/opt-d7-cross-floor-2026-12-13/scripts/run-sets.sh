#!/bin/bash
# Runs the D3 and D5 production builds back to back with the same harness. Servers: D3 on 3944, D5 on 3945.
export TEMP='E:\tmp\waysvg' TMP='E:\tmp\waysvg' NODE_PATH=/f/projects/WaySvgOpt/node_modules
cd /f/projects/WaySvgOpt/artifacts/perf/opt-d5-route-worker-2026-12-13
B=F:/projects/WaySvgOpt/apps/web
run() { # name port dist extra...
  name=$1; port=$2; dist=$3; shift 3
  node scripts/measure3x-d5.mjs --mode full --runs 5 --only 1080 --url http://127.0.0.1:$port/ --build-dir $B/$dist --out-dir runs/$name "$@" > runs-$name.log 2>&1
}
run d3 3944 .next-perf-3x-d3 --scen S1,S2,S34,S7,S8
run d5 3945 .next-perf-3x-d5 --scen S1,S2,S34,S7,S8
run d3-dwell 3944 .next-perf-3x-d3 --scen S2,S34 --dwell 3000 --click-delay 2500
run d5-dwell 3945 .next-perf-3x-d5 --scen S2,S34 --dwell 3000 --click-delay 2500
echo ALLDONE > runs-done.flag
