import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, realpath, rename, rm, stat, type FileHandle } from 'node:fs/promises';
import path from 'node:path';

/** Pictures. */
export const MAX_MEDIA_BYTES = 20 * 1024 * 1024;
/** One video file (media-compress VIDEO_MAX_BYTES). next.config.mjs must let a request this large through. */
export const MAX_VIDEO_BYTES = 60 * 1024 * 1024;
const allowed = new Map([
  ['image/jpeg', '.jpg'], ['image/png', '.png'], ['image/webp', '.webp'], ['image/avif', '.avif'],
  ['video/mp4', '.mp4'], ['video/webm', '.webm'],
]);
const root = () => path.resolve(process.env.WAYFINDING_MEDIA_STORE || path.join(process.cwd(), '.data', 'media'));

/** AVIF is an ISO BMFF file: a leading `ftyp` box whose major or compatible brands include `avif` (still) or `avis` (sequence). */
export function isAvifBytes(bytes: Uint8Array) {
  if (bytes.length < 16) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const boxSize = view.getUint32(0);
  if (String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]) !== 'ftyp') return false;
  if (boxSize < 16 || boxSize > bytes.length || boxSize > 4096 || boxSize % 4 !== 0) return false;
  const brand = (offset: number) => String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);
  if (brand(8) === 'avif' || brand(8) === 'avis') return true;
  for (let offset = 16; offset + 4 <= boxSize; offset += 4) if (brand(offset) === 'avif' || brand(offset) === 'avis') return true;
  return false;
}

export function validateMediaUpload(file: { name: string; type: string; size: number }) {
  const extension = allowed.get(file.type);
  if (!extension) throw new Error('Unsupported media type. Use JPEG, PNG, WebP, AVIF, MP4, or WebM.');
  const max = file.type.startsWith('video/') ? MAX_VIDEO_BYTES : MAX_MEDIA_BYTES;
  if (!Number.isSafeInteger(file.size) || file.size < 1 || file.size > max) throw new Error(`File must be between 1 byte and ${max / 1024 / 1024} MB.`);
  if (file.name.length > 180 || /[\\/\0-\x1f\x7f]/.test(file.name) || file.name === '.' || file.name === '..') throw new Error('Unsafe filename. Rename the file and try again.');
  if (path.extname(file.name).toLowerCase() !== extension) throw new Error('Filename extension does not match the declared media type.');
  return extension;
}

export async function storeMedia(file: File) {
  const extension = validateMediaUpload(file);
  const bytes = Buffer.from(await file.arrayBuffer());
  const signature = extension === '.jpg' ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes.at(-2) === 0xff && bytes.at(-1) === 0xd9
    : extension === '.png' ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : extension === '.webp' ? bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP'
    : extension === '.avif' ? isAvifBytes(bytes)
    : extension === '.mp4' ? bytes.toString('ascii', 4, 8) === 'ftyp'
    : bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  if (!signature) throw new Error('File contents do not match the declared media type.');
  const base = root();
  await mkdir(base, { recursive: true });
  const safeRoot = await realpath(base);
  const name = `${createHash('sha256').update(randomUUID()).digest('hex')}${extension}`;
  const target = path.join(safeRoot, name);
  if (path.dirname(target) !== safeRoot) throw new Error('Invalid media destination.');
  const temporary = `${target}.${randomUUID()}.tmp`;
  try {
    const handle = await open(temporary, 'wx', 0o600);
    try { await handle.writeFile(bytes); await handle.sync(); }
    finally { await handle.close(); }
    await rename(temporary, target);
  } finally { await rm(temporary, { force: true }); }
  return { url: `/api/media/${name}`, type: file.type };
}

/** A stored file by its public name, without opening it. Null for any name this store did not make. */
export async function findStoredMedia(name: string): Promise<{ path: string; type: string; size: number } | null> {
  if (!/^[a-f0-9]{64}\.(?:jpg|png|webp|avif|mp4|webm)$/.test(name)) return null;
  const type = [...allowed].find(([, extension]) => extension === path.extname(name))?.[0];
  if (!type) return null;
  try {
    const safeRoot = await realpath(root());
    const target = path.resolve(safeRoot, name);
    if (path.dirname(target) !== safeRoot) return null;
    const info = await stat(target);
    return info.isFile() ? { path: target, type, size: info.size } : null;
  } catch { return null; }
}

const STREAM_CHUNK_BYTES = 64 * 1024;
/** Bytes `start` to `end` (inclusive), read a chunk at a time as the client takes them. The file opens at the first read and closes at the end, on an error, or when the client leaves. */
export function streamStoredMedia(target: string, start: number, end: number): ReadableStream<Uint8Array> {
  let handle: FileHandle | undefined; let position = start;
  const close = async () => { const open = handle; handle = undefined; await open?.close(); };
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        if (position > end) { await close(); controller.close(); return; }
        handle ??= await open(target, 'r');
        const chunk = new Uint8Array(Math.min(STREAM_CHUNK_BYTES, end - position + 1));
        const { bytesRead } = await handle.read(chunk, 0, chunk.length, position);
        if (bytesRead === 0) throw new Error('Media file ended early.');
        position += bytesRead;
        controller.enqueue(bytesRead === chunk.length ? chunk : chunk.subarray(0, bytesRead));
        if (position > end) { await close(); controller.close(); }
      } catch (error) { await close().catch(() => {}); throw error; }
    },
    cancel: close,
  }, { highWaterMark: 0 });
}

export async function readStoredMedia(name: string) {
  const media = await findStoredMedia(name);
  if (!media) return null;
  try { const { readFile } = await import('node:fs/promises'); return { bytes: await readFile(media.path), type: media.type }; } catch { return null; }
}
