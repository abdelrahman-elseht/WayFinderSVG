set -x
cd /f/projects/WaySvgOpt
export TEMP='E:\tmp\waysvg' TMP='E:\tmp\waysvg'
D=artifacts/perf/follow-view-2026-12-13
C="node $D/scripts/capture.mjs --out $D/raw"
$C --scenario gf --dest Lounge --follow 1 --name a-gf-follow-on --video 1 --stills 4
$C --scenario cross --dest LIBRARY --follow 1 --name b-cross-follow-on --video 1 --stills 0
$C --scenario gf --dest Lounge --follow 0 --name c-gf-follow-off --video 1
$C --scenario gf --dest Lounge --follow 1 --rate 6 --name fps6x-follow-on
$C --scenario gf --dest Lounge --follow 0 --rate 6 --name fps6x-follow-off
$C --scenario cross --dest LIBRARY --follow 1 --rate 6 --name fps6x-cross-follow-on
$C --scenario cross --dest LIBRARY --follow 0 --rate 6 --name fps6x-cross-follow-off
echo ALLDONE
