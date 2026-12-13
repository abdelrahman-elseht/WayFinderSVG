// Aggregates measure-default.json / measure-8192.json and the per-run Vitest logs into per-file.json.
// Read-only over the repo; writes only into this evidence folder.
// Usage: node aggregate.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ev = dirname(fileURLToPath(import.meta.url));
const strip = (s) => s.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');
const load = (heap) => {
  const p = join(ev, `measure-${heap}.json`);
  if (!existsSync(p)) return [];
  const raw = JSON.parse(readFileSync(p, 'utf8').replace(/^﻿/, ''));
  return Array.isArray(raw) ? raw : [raw];
};

function parseLog(path, errPath) {
  if (!path || !existsSync(path)) return null;
  const text = strip(readFileSync(path, 'utf8'));
  const errText = errPath && existsSync(errPath) ? strip(readFileSync(errPath, 'utf8')) : '';
  const all = text + '\n' + errText;
  const grab = (re) => { const m = text.match(re); return m ? m[0] : null; };
  const filesLine = grab(/Test Files\s+.*$/m);
  const testsLine = grab(/^\s*Tests\s+.*$/m);
  const durLine = grab(/Duration\s+[\d.]+m?s.*$/m);
  let durationMs = null;
  if (durLine) {
    const m = durLine.match(/Duration\s+([\d.]+)(ms|s)/);
    if (m) durationMs = m[2] === 's' ? Math.round(parseFloat(m[1]) * 1000) : Math.round(parseFloat(m[1]));
  }
  const count = (label) => {
    if (!testsLine) return null;
    const m = testsLine.match(new RegExp(`(\\d+) ${label}`));
    return m ? parseInt(m[1], 10) : 0;
  };
  // Per-test lines carry "<n> MB heap used" when --logHeapUsage is on.
  const heaps = [...text.matchAll(/(\d+) MB heap used/g)].map((m) => parseInt(m[1], 10));
  const errLine = all.split('\n').find((l) => /(AssertionError|TestingLibraryElementError|Error: Test timed out|^\s*Error:|TypeError|ReferenceError|SyntaxError)/.test(l) && !/Vite config|VITE_CONFIG/.test(l)) || null;
  const oomLine = all.split('\n').find((l) => /heap out of memory|JavaScript heap|FATAL ERROR|Allocation failed/i.test(l)) || null;
  return {
    filesLine: filesLine ? filesLine.trim() : null,
    testsLine: testsLine ? testsLine.trim() : null,
    testsPassed: count('passed'),
    testsFailed: count('failed'),
    durationMs,
    maxHeapUsedMB: heaps.length ? Math.max(...heaps) : null,
    firstErrorLine: errLine ? errLine.trim().slice(0, 300) : null,
    oomLine: oomLine ? oomLine.trim().slice(0, 300) : null,
  };
}

const rows = new Map();
for (const heap of ['default', '8192']) {
  for (const r of load(heap)) {
    const log = parseLog(r.stdout, r.stderr);
    const errLog = null;
    const entry = rows.get(r.file) || { file: r.file };
    entry[heap] = {
      exitCode: r.exitCode,
      wallMs: r.wallMs,
      peakTreeMB: r.peakTreeMB,
      peakSingleProcMB: r.peakSingleProcMB,
      peakProcessCount: r.peakProcessCount,
      timedOut: r.timedOut,
      oomSignature: r.oomSignature,
      testFiles: log ? log.filesLine : null,
      testsLine: log ? log.testsLine : null,
      testsPassed: log ? log.testsPassed : null,
      testsFailed: log ? log.testsFailed : null,
      vitestDurationMs: log ? log.durationMs : null,
      maxHeapUsedMB: log ? log.maxHeapUsedMB : null,
      firstErrorLine: log ? log.firstErrorLine : null,
      oomLine: (log && log.oomLine) || null,
    };
    rows.set(r.file, entry);
  }
}

const out = [...rows.values()].sort((a, b) => a.file.localeCompare(b.file));
writeFileSync(join(ev, 'per-file.json'), JSON.stringify(out, null, 2));

// Ranking by sampled peak working set at 8192 MB (no heap cap), falling back to default.
const rank = out
  .map((e) => ({ file: e.file, peak8192: e['8192']?.peakTreeMB ?? null, peakDefault: e.default?.peakTreeMB ?? null, heapUsed8192: e['8192']?.maxHeapUsedMB ?? null, tests: e['8192']?.testsLine ?? e.default?.testsLine ?? null, oomDefault: e.default?.oomSignature ?? null, exitDefault: e.default?.exitCode ?? null, exit8192: e['8192']?.exitCode ?? null }))
  .sort((a, b) => (b.peak8192 ?? 0) - (a.peak8192 ?? 0));
writeFileSync(join(ev, 'ranking.json'), JSON.stringify(rank, null, 2));
console.log(`files=${out.length}`);
for (const r of rank.slice(0, 12)) console.log(`${String(r.peak8192).padStart(8)} MB  def=${String(r.peakDefault).padStart(8)}  heapUsed8192=${r.heapUsed8192}  exit8192=${r.exit8192} oomDef=${r.oomDefault}  ${r.file}  | ${r.tests}`);
