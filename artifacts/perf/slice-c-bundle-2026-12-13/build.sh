#!/bin/bash
# Usage: build.sh <label> [SLICE_C_MAPS=1]  — backs up tracked prebuild-touched files, builds into .next-slice-c, restores, logs sha checks.
set -u
cd /f/projects/WaySvgOpt
LOG=artifacts/perf/slice-c-bundle-2026-12-13/sha-checks.log
BK=/e/tmp/waysvg/slice-c-backup
export TEMP=E:\\tmp\\waysvg TMP=E:\\tmp\\waysvg
label=$1
mkdir -p $BK
for f in apps/web/public/maps/B03/*/master.svg apps/web/public/maps/B03/*/master.display.svg apps/web/lib/map-raster-manifest.json apps/web/next-env.d.ts; do mkdir -p $BK/$(dirname $f); cp -p $f $BK/$f; done
echo "== $label before-build $(date -Is)" >> $LOG
sha256sum apps/web/public/maps/B03/01/master.svg >> $LOG
git diff --stat >> $LOG 2>&1
DIST=${DIST:-.next-slice-c}; rm -rf apps/web/$DIST
NEXT_DIST_DIR=$DIST SLICE_C_MAPS=${2:-0} npm run build -- ${BUILD_FLAGS:-} > artifacts/perf/slice-c-bundle-2026-12-13/build-$label.log 2>&1
echo "build exit $?" >> $LOG
for f in apps/web/public/maps/B03/*/master.svg apps/web/public/maps/B03/*/master.display.svg apps/web/lib/map-raster-manifest.json apps/web/next-env.d.ts; do cp -p $BK/$f $f; done
echo "== $label after-build restore" >> $LOG
sha256sum apps/web/public/maps/B03/01/master.svg >> $LOG
echo "expect 2f4336069efcbd85fbb9d54507fd0cd208d8bd9adca4641a7bccbde2894df0a8" >> $LOG
git diff --stat >> $LOG 2>&1
