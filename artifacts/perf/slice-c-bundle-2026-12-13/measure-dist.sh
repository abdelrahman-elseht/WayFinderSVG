#!/bin/bash
# Usage: measure-dist.sh <distDir> <label> — starts prod server on 3926 for that dist, measures main thread, stops it by PID.
cd /f/projects/WaySvgOpt
export TEMP='E:\tmp\waysvg' TMP='E:\tmp\waysvg'
NEXT_DIST_DIR=$1 node node_modules/next/dist/bin/next start apps/web -p 3926 -H 127.0.0.1 > /e/tmp/waysvg/srv-$2.log 2>&1 &
PID=$!
sleep 7
cd artifacts/perf/slice-c-bundle-2026-12-13
NODE_PATH=../../../node_modules node main-thread.mjs http://127.0.0.1:3926/ $2 ${3:-3} ${4:-main-thread.json} | tail -4
for P in $(netstat -ano | grep LISTENING | grep ":3926 " | awk "{print \$5}"); do taskkill //PID $P //T //F > /dev/null 2>&1; done
