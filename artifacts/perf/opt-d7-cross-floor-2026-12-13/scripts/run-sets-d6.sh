#!/bin/bash
# D5 build on 3945, D6 build on 3946, back to back with the D5 harness.
export TEMP='E:\tmp\waysvg' TMP='E:\tmp\waysvg' NODE_PATH=/f/projects/WaySvgOpt/node_modules
cd /f/projects/WaySvgOpt/artifacts/perf/opt-d6-select-freezes-2026-12-13
B=F:/projects/WaySvgOpt/apps/web
run() { name=$1; port=$2; dist=$3; shift 3
  node scripts/measure3x-d5.mjs --mode full --runs 5 --only 1080 --url http://127.0.0.1:$port/ --build-dir $B/$dist --out-dir runs/$name "$@" > runs-$name.log 2>&1; }
run d5 3945 .next-perf-3x-d5 --scen S1,S2,S34,S7,S8
run d6 3946 .next-perf-d6 --scen S1,S2,S34,S7,S8
run d5-s34 3945 .next-perf-3x-d5 --scen S34 --runs 10
run d6-s34 3946 .next-perf-d6 --scen S34 --runs 10
echo ALLDONE > runs-done.flag
