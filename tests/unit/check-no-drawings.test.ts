// Owns: the release check that keeps client drawings out (scripts/release/check-no-drawings.mjs). Made-up content only.
import { execFileSync } from 'node:child_process';
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { checkFolder, inspect } from '../../scripts/release/check-no-drawings.mjs';

const text = (value: string) => Buffer.from(value, 'utf8');
const vectors = `<svg>${'<path data-layer="A-WALL" d="M0,0L1,1"/>'.repeat(30)}</svg>`;

function zip(name: string, content: Buffer) {
  const packed = deflateRawSync(content), local = Buffer.alloc(30), central = Buffer.alloc(46), end = Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt16LE(name.length, 26);
  central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(8, 10); central.writeUInt32LE(packed.length, 20); central.writeUInt16LE(name.length, 28);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 10); end.writeUInt32LE(30 + name.length + packed.length, 16);
  return Buffer.concat([local, text(name), packed, central, text(name), end]);
}

describe('release check for client drawings', () => {
  it('stops drawing files by name and by content', () => {
    expect(inspect('plans/ground.DWG', text('x'))).toHaveLength(1);
    expect(inspect('notes.txt', text('%PDF-1.7 ...'))).toHaveLength(1);
    expect(inspect('data.bin', text('AC1032 ...'))).toHaveLength(1);
    expect(inspect('data.txt', text('  0\r\nSECTION\r\n  2\r\nHEADER\r\n'))).toHaveLength(1);
  });

  it('stops extracted lines, also inside a zip', () => {
    expect(inspect('old/copy.svg', text(vectors))).toHaveLength(1);
    expect(inspect('source/0001.json', text(JSON.stringify({ rawToDisplay: [1], layerCounts: { 'A-WALL': 3 } })))).toHaveLength(1);
    expect(inspect('trace.zip', zip('resources/map.svg', text(vectors)))).toEqual([expect.stringContaining('resources/map.svg')]);
    expect(inspect('trace.zip', zip('readme.txt', text('hello')))).toEqual([]);
    expect(inspect('broken.zip', text('PK\x03\x04 not a zip'))).toHaveLength(1);
  });

  it('allows the map picture the app needs, only at its own address', () => {
    expect(inspect('apps/web/public/maps/ANY/GF/master.svg', text(vectors))).toEqual([]);
    expect(inspect('apps/web/public/maps/ANY/GF/other.svg', text(vectors))).toHaveLength(1);
  });

  it('finds no client drawing in the files of this repository', () => {
    const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
    expect(checkFolder(process.cwd(), { files, history: false }).problems).toEqual([]);
  });
});
