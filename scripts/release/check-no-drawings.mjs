// Fails when a release folder holds a client drawing or the data extracted from one (plan task U006, docs/PRIVATE_DRAWINGS.md).
// Usage: node scripts/release/check-no-drawings.mjs [folder] [--no-history]
//   folder        what is delivered, after `npm run build` (default: this repository)
//   --no-history  for a developer's clone: do not look in git history, which still holds the drawings
// Finds, also inside .zip files: drawing files by name and by content, exact copies of the private files (drawing-fingerprints.json),
// lines extracted from a CAD drawing, and in git history the private files.
// Allowed: the map picture of each floor (ALLOWED), which the app needs. Does not look in node_modules, and cannot recognise a new
// screenshot or crop of a drawing: a person has to look at new pictures.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const known = JSON.parse(readFileSync(path.join(HERE, 'drawing-fingerprints.json'), 'utf8')).files;
const knownSha256 = new Set(known.map(file => file.sha256));
const knownBlobs = new Set(known.map(file => file.gitBlob));

export const ALLOWED = /^(?:maps\/[^/]+\/[^/]+\/master\.svg|apps\/web\/public\/maps\/[^/]+\/[^/]+\/master(?:\.display)?\.svg)$/;
const DRAWING_NAME = /\.(?:pdf|dwg|dxf|dwt|dws|dgn|dwf|dwfx|rvt|ifc|skp)$/i;
const VECTOR_LIMIT = 20;
const atLeast = (text, pattern, limit) => { let n = 0; for (const _ of text.matchAll(pattern)) if (++n >= limit) return true; return false; };

function* zipEntries(data) {
  let end = data.length - 22;
  while (end >= 0 && data.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error('no zip directory');
  let at = data.readUInt32LE(end + 16);
  for (let i = data.readUInt16LE(end + 10); i > 0; i--) {
    if (data.readUInt32LE(at) !== 0x02014b50) throw new Error('damaged zip directory');
    const method = data.readUInt16LE(at + 10), size = data.readUInt32LE(at + 20), nameLength = data.readUInt16LE(at + 28);
    const local = data.readUInt32LE(at + 42), name = data.toString('utf8', at + 46, at + 46 + nameLength);
    const start = local + 30 + data.readUInt16LE(local + 26) + data.readUInt16LE(local + 28);
    const packed = data.subarray(start, start + size);
    if (method !== 0 && method !== 8) throw new Error(`cannot open ${name}`);
    yield [name, method === 8 ? inflateRawSync(packed) : packed];
    at += 46 + nameLength + data.readUInt16LE(at + 30) + data.readUInt16LE(at + 32);
  }
}

// The reasons why one file must not be delivered. An empty list means it may be.
export function inspect(name, data) {
  if (knownSha256.has(createHash('sha256').update(data).digest('hex'))) return ['a copy of a private drawing file'];
  if (DRAWING_NAME.test(name)) return ['a drawing file'];
  const head = data.toString('latin1', 0, 1024);
  if (head.includes('%PDF-') || /^AC10\d\d/.test(head) || head.startsWith('AutoCAD Binary DXF') || /^\s*0\r?\n\s*SECTION\r?\n/.test(head)) return ['drawing content under another name'];
  if (/^PK(?:\x03\x04|\x05\x06)/.test(head)) {
    const found = [];
    try { for (const [entry, content] of zipEntries(data)) found.push(...inspect(entry, content).map(reason => `${entry}: ${reason}`)); }
    catch (error) { found.push(`a zip that could not be checked (${error.message})`); }
    return found;
  }
  if (ALLOWED.test(name) || data.subarray(0, 8000).includes(0)) return [];
  const text = data.toString('latin1');
  if (atLeast(text, /data-layer=\\?["']/g, VECTOR_LIMIT)) return ['vector lines of a drawing, with its layer names'];
  if (/\\?"layerCounts\\?"\s*:/.test(text) && /\\?"rawToDisplay\\?"\s*:/.test(text)) return ['everything extracted from a drawing'];
  if (atLeast(text, /\\?"layer\\?"\s*:\s*\\?"/g, VECTOR_LIMIT) && atLeast(text, /\\?"points\\?"\s*:\s*\[/g, VECTOR_LIMIT)) return ['lines extracted from a drawing'];
  if (/JVBER[i]0/.test(text)) return ['a PDF written as text'];
  return [];
}

/** @param {string} folder @param {{ files?: string[], history?: boolean }} [options] */
export function checkFolder(folder, { files, history = true } = {}) {
  const root = path.resolve(folder), problems = /** @type {string[]} */ ([]);
  const names = files ?? list(root);
  for (const name of names) for (const reason of inspect(name, readFileSync(path.join(root, name)))) problems.push(`${name}: ${reason}`);
  if (history && existsSync(path.join(root, '.git'))) {
    const objects = execFileSync('git', ['-C', root, 'cat-file', '--batch-all-objects', '--batch-check=%(objectname)'], { encoding: 'utf8', maxBuffer: 1 << 30 }).split('\n');
    const inHistory = objects.filter(id => knownBlobs.has(id)).length;
    if (inHistory) problems.push(`.git: the history holds ${inHistory} private drawing files. Deliver a copy without history (docs/PRIVATE_DRAWINGS.md)`);
  }
  return { checked: names.length, problems };
}

function list(root, relative = '') {
  return readdirSync(path.join(root, relative), { withFileTypes: true }).flatMap(entry => {
    const name = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.isDirectory()) return entry.name === 'node_modules' || name === '.git' ? [] : list(root, name);
    return entry.isFile() ? [name] : [];
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const folder = args.find(arg => !arg.startsWith('--')) ?? path.resolve(HERE, '../..');
  const { checked, problems } = checkFolder(folder, { history: !args.includes('--no-history') });
  for (const problem of problems) console.error(`FOUND  ${problem}`);
  console.log(problems.length ? `FAILED: ${problems.length} problems in ${checked} files` : `PASSED: no client drawing in ${checked} files${args.includes('--no-history') ? ' (history not checked)' : ''}`);
  if (problems.length) process.exitCode = 1;
}
