// Writes drawing-fingerprints.json: checksums (no content) of every private drawing file, for check-no-drawings.mjs.
// Usage: node scripts/release/make-fingerprints.mjs <private drawings folder>. Run it again when drawings are added there.
// Files that are also in this repository on purpose (the map picture master.svg) are left out.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const folder = process.argv[2];
if (!folder) { console.error('Usage: node scripts/release/make-fingerprints.mjs <private drawings folder>'); process.exit(1); }
const hash = (kind, data) => createHash(kind).update(data).digest('hex');
const inRepository = new Set(execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean)
  .map(file => { try { return hash('sha256', readFileSync(path.join(ROOT, file))); } catch { return ''; } }));
const files = new Map();
for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const full = path.join(entry.parentPath, entry.name);
  const data = readFileSync(full);
  const sha256 = hash('sha256', data);
  if (path.dirname(full) === path.resolve(folder) && /^(README\.md|SHA256SUMS)$/.test(entry.name) || inRepository.has(sha256)) continue;
  files.set(sha256, hash('sha1', Buffer.concat([Buffer.from(`blob ${data.length}\0`), data])));
}
const sorted = [...files].sort(([a], [b]) => a.localeCompare(b)).map(([sha256, gitBlob]) => ({ sha256, gitBlob }));
writeFileSync(path.join(ROOT, 'scripts/release/drawing-fingerprints.json'), `{ "schemaVersion": 1, "files": [\n${sorted.map(file => JSON.stringify(file)).join(',\n')}\n] }\n`);
console.log(`${sorted.length} private files fingerprinted`);
