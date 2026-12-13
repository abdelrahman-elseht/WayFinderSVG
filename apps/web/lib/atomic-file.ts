// Owns: the lock-file and atomic-write primitives shared by the JSON stores under .data/ (content-store, kiosk-settings-store).
// Does not own: store shapes, validation or revision rules (each store keeps its own).
import { randomUUID } from 'node:crypto';
import { mkdir, open, rename, rm } from 'node:fs/promises';
import path from 'node:path';

/** Exclusive lock file (`wx`), retried for about 2.5 s. Returns the release function. */
export async function acquireLock(lockPath: string, label = 'store'): Promise<() => Promise<void>> {
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      const handle = await open(lockPath, 'wx');
      return async () => { await handle.close(); await rm(lockPath, { force: true }); };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      await new Promise(resolve => setTimeout(resolve, 25));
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
