#!/bin/bash
export TEMP='E:\tmp\waysvg' TMP='E:\tmp\waysvg' VITE_CONFIG_NATIVE_IGNORE_WARNING=true
cd /f/projects/WaySvgOpt; D=artifacts/perf/opt-d5-route-worker-2026-12-13/tests
npx tsc --noEmit > $D/typecheck.log 2>&1; echo "typecheck exit $?" >> $D/typecheck.log
npm run validate:data > $D/validate-data.log 2>&1; echo "exit $?" >> $D/validate-data.log
npm run test:data > $D/test-data.log 2>&1; echo "exit $?" >> $D/test-data.log
for f in tests/unit/route-speculation.test.ts tests/integration/multifloor-wayfinding.test.tsx tests/integration/app-state.qa.test.tsx tests/integration/visual-playback.qa.test.tsx tests/integration/a11y-keyboard-nav.test.tsx tests/integration/route-captions.test.tsx tests/unit/instructions.test.ts tests/unit/routing.test.ts tests/unit/graph-fingerprint.test.ts tests/unit/published-navigation-caching.test.ts tests/unit/route-worker.test.ts; do
  n=$(basename $f | sed 's/\.test\.tsx\?$//'); npx vitest run $f > $D/$n.log 2>&1; echo "exit $?" >> $D/$n.log
done
echo done > $D/.finished
