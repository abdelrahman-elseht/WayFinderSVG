#!/bin/bash
# usage: run-s8-quick.sh <port> <distdir> <outname> <runs> [extra args]
export TEMP='E:\tmp\waysvg' TMP='E:\tmp\waysvg' NODE_PATH=/f/projects/WaySvgOpt/node_modules
cd /f/projects/WaySvgOpt/artifacts/perf/opt-d7-cross-floor-2026-12-13
port=$1; dist=$2; name=$3; runs=$4; shift 4
node scripts/measure3x-d7.mjs --mode full --runs $runs --only 1080 --url http://127.0.0.1:$port/ --build-dir F:/projects/WaySvgOpt/apps/web/$dist --out-dir runs/$name "$@"
