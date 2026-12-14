#!/bin/bash
# usage: build.sh <distdir> <logname>. Backs up and restores master.svg around the build (prebuild overwrites it).
export TEMP='E:\tmp\waysvg' TMP='E:\tmp\waysvg'
cd /f/projects/WaySvgOpt
M=apps/web/public/maps/B03/01/master.svg
cp $M E:/tmp/waysvg/master-01-backup.svg
MF=apps/web/lib/map-raster-manifest.json; cp $MF E:/tmp/waysvg/manifest-backup.json
NEXT_DIST_DIR=$1 npm run build > artifacts/perf/opt-d7-cross-floor-2026-12-13/$2 2>&1; echo "build exit $?" >> artifacts/perf/opt-d7-cross-floor-2026-12-13/$2
cp E:/tmp/waysvg/master-01-backup.svg $M; cp E:/tmp/waysvg/manifest-backup.json $MF
sha256sum $M >> artifacts/perf/opt-d7-cross-floor-2026-12-13/$2
