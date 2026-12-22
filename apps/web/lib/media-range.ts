// Owns: reading one HTTP `Range` header (RFC 9110, bytes only) for the media route. Pure. Safari asks for a range before it plays any video.
// Tests: tests/unit/media-range.test.ts

export type ByteRange = { start: number; end: number };

/**
 * null: serve the whole file (no header, another unit, several ranges, or a malformed header, all of which a server may ignore).
 * 'unsatisfiable': answer 416. Otherwise the inclusive byte range, clipped to the file.
 */
export function parseRange(header: string | null, size: number): ByteRange | 'unsatisfiable' | null {
  const match = /^bytes=\s*(\d*)-(\d*)\s*$/i.exec(header ?? '');
  if (!match || (match[1] === '' && match[2] === '')) return null;
  if (match[1] === '') {
    const length = Number(match[2]);
    if (length === 0 || size === 0) return 'unsatisfiable';
    return { start: Math.max(0, size - length), end: size - 1 };
  }
  const start = Number(match[1]); const end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
  if (match[2] !== '' && Number(match[2]) < start) return null;
  return start >= size ? 'unsatisfiable' : { start, end };
}
