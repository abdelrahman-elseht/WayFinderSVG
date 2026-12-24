// Baseline of the tests that fail today (U001). Usage: node scripts/baseline/tests.mjs <output folder>
// Writes tests-failed.txt (one failing test per line, sorted) and tests-summary.json. Some tests need Python with the packages of
// scripts/semantic-map/requirements.txt and scripts/map-ingest/requirements.txt: set PYTHON_EXECUTABLE to that Python.
// Time limits are raised so that a busy computer does not add failures of its own. Tracked files under artifacts/ that a test
// rewrites are put back.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = process.argv[2];
if (!out) { console.error('Usage: node scripts/baseline/tests.mjs <output folder>'); process.exit(1); }
const outDir = path.resolve(out);
mkdirSync(outDir, { recursive: true });
const changed = () => execFileSync('git', ['diff', '--name-only'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
const before = new Set(changed());

const report = path.join(outDir, 'vitest-report.json');
const run = spawnSync(process.execPath, [path.join(ROOT, 'node_modules/vitest/vitest.mjs'), 'run', '--testTimeout=60000', '--hookTimeout=60000',
  '--reporter=default', '--reporter=json', `--outputFile=${report}`], { cwd: ROOT, stdio: 'inherit' });
if (run.error) throw run.error;

const rewritten = changed().filter(file => file.startsWith('artifacts/') && !before.has(file));
if (rewritten.length) execFileSync('git', ['checkout', '--', ...rewritten], { cwd: ROOT });

const result = JSON.parse(readFileSync(report, 'utf8'));
const failed = [];
for (const file of result.testResults) {
  const name = path.relative(ROOT, file.name).replaceAll('\\', '/');
  const tests = file.assertionResults.filter(test => test.status === 'failed');
  failed.push(...tests.map(test => `${name} | ${test.fullName}`));
  if (file.status === 'failed' && !tests.length) failed.push(`${name} | (the file does not load)`);
}
failed.sort();
writeFileSync(path.join(outDir, 'tests-failed.txt'), failed.join('\n') + '\n');
writeFileSync(path.join(outDir, 'tests-summary.json'), JSON.stringify({ total: result.numTotalTests, passed: result.numPassedTests,
  failed: result.numFailedTests, skipped: result.numPendingTests, filesThatDoNotLoad: failed.filter(line => line.endsWith('(the file does not load)')).length,
  rewrittenByTestsAndRestored: rewritten }, null, 2) + '\n');
console.log(`${result.numFailedTests} of ${result.numTotalTests} tests fail`);
