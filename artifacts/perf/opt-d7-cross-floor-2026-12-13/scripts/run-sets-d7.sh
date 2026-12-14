#!/bin/bash
# usage: run-sets-d7.sh <label> <port> <distdir> ; cold sets then warm sets, all at 3x CPU, 1080p, headed Chrome real GPU.
export TEMP='E:\tmp\waysvg' TMP='E:\tmp\waysvg' NODE_PATH=/f/projects/WaySvgOpt/node_modules
cd /f/projects/WaySvgOpt/artifacts/perf/opt-d7-cross-floor-2026-12-13
L=$1; P=$2; D=$3; B=F:/projects/WaySvgOpt/apps/web/$D
run() { name=$1; shift; node scripts/measure3x-d7.mjs --mode full --only 1080 --url http://127.0.0.1:$P/ --build-dir $B --out-dir runs/$L-$name "$@" > runs/$L-$name.log 2>&1; }
run cold --runs 5 --scen S1,S2,S34,S7,S8 --dialog-dwell 2500
run cold-s8-d0 --runs 5 --scen S8 --dialog-dwell 0
run cold-s34 --runs 10 --scen S34
rm -rf E:/tmp/waysvg/prof-$L
run warm --runs 6 --scen S1,S2,S34,S7,S8 --dialog-dwell 2500 --profile-dir E:/tmp/waysvg/prof-$L
run warm-s8-d0 --runs 6 --scen S8 --dialog-dwell 0 --profile-dir E:/tmp/waysvg/prof-$L
echo done > runs/$L-done.flag
