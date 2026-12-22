// Owns: the lock-file and atomic-write primitives shared by the JSON stores under .data/ (content-store, kiosk-settings-store, venue-store).
// Does not own: store shapes, validation or revision rules (each store keeps its own).
import { randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';

/** Every holder is done within milliseconds, so a lock this old was left by a power cut or a killed server. */
export const STALE_LOCK_MS = 30_000;
type LockNote = { token: string; at: number };

/** Who holds the lock and since when; null when it is gone. A lock without a readable note (written by an older version, or cut off while writing) counts from the file time. */
async function readLock(lockPath: string): Promise<LockNote | null> {
  try {
    const [text, metadata] = await Promise.all([readFile(lockPath, 'utf8'), stat(lockPath)]);
    try {
      const note = JSON.parse(text) as Partial<LockNote>;
      if (typeof note?.token === 'string' && typeof note.at === 'number') return { token: note.token, at: note.at };
    } catch { /* use the file time */ }
    return { token: `file:${metadata.mtimeMs}`, at: metadata.mtimeMs };
  } catch (error) {
    // Windows can refuse a file that is being deleted at this moment: it is as good as gone.
    if (['ENOENT', 'EPERM', 'EBUSY'].includes((error as NodeJS.ErrnoException).code ?? '')) return null;
    throw error;
  }
}
/** A time far in the future is stale too: the clock was wrong when it was written. */
const isStale = (note: LockNote, staleMs: number) => Math.abs(Date.now() - note.at) > staleMs;

/** Removes a stale lock. Only one waiter at a time may do it, and it looks again first, so nobody removes the fresh lock of the waiter before it. */
async function clearStaleLock(lockPath: string, staleMs: number): Promise<void> {
  const guard = `${lockPath}.takeover`;
  try { await (await open(guard, 'wx')).close(); } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    const left = await readLock(guard);
    if (left && isStale(left, staleMs)) await rm(guard, { force: true });
    return;
  }
  try {
    const note = await readLock(lockPath);
    if (note && isStale(note, staleMs)) await rm(lockPath, { force: true });
  } finally { await rm(guard, { force: true }); }
}

/** Exclusive lock file (`wx`), retried for about 2.5 s. A lock older than `staleMs` is taken over. Returns the release function. */
export async function acquireLock(lockPath: string, label = 'store', staleMs = STALE_LOCK_MS): Promise<() => Promise<void>> {
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      const handle = await open(lockPath, 'wx'); const token = randomUUID();
      try { await handle.writeFile(JSON.stringify({ token, at: Date.now() } satisfies LockNote)); } finally { await handle.close(); }
      // Only our own lock is removed: if we were so slow that someone took it over, theirs stays.
      return async () => { const now = await readLock(lockPath); if (!now || now.token === token) await rm(lockPath, { force: true }); };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      const note = await readLock(lockPath);
      if (note && isStale(note, staleMs)) await clearStaleLock(lockPath, staleMs);
      else await new Promise(resolve => setTimeout(resolve, 25));
    }
  }
  throw new Error(`Timed out waiting for ${label} lock`);
}

/** Writes through a synced temporary file and renames it over the target, so readers never see a partial file. */
export async function writeFileAtomic(target: string, text: string): Promise<void> {
  await mkdir(path.dirname(target), { recursive: true });
  const temporary = `${target}.${process.pid}.${randomUUID()}.tmp`;
  try {
    const handle = await open(temporary, 'wx');
    try {
      await handle.writeFile(text, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(temporary, target);
  } finally {
    await rm(temporary, { force: true });
  }
}
