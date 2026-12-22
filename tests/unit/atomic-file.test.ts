// Ownership: the lock and atomic write shared by every store (lib/atomic-file.ts), including a server killed in the middle of a write (T006).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { acquireLock, STALE_LOCK_MS, writeFileAtomic } from '../../apps/web/lib/atomic-file';

let directory = ''; let target = ''; let lock = '';
beforeEach(async () => { directory = await mkdtemp(path.join(os.tmpdir(), 'wayfinding-lock-')); target = path.join(directory, 'store.json'); lock = `${target}.lock`; });
afterEach(async () => { await rm(directory, { recursive: true, force: true }); });
const exists = (file: string) => stat(file).then(() => true, () => false);

describe('store lock', () => {
  it('lets one holder in at a time and leaves nothing behind', async () => {
    let inside = 0; let most = 0;
    await Promise.all(Array.from({ length: 12 }, async () => { const release = await acquireLock(lock); inside += 1; most = Math.max(most, inside); await new Promise(resolve => setTimeout(resolve, 4)); inside -= 1; await release(); }));
    expect(most).toBe(1); expect(await readdir(directory)).toEqual([]);
  });
  it('waits for a fresh lock, then gives up', async () => {
    await writeFile(lock, JSON.stringify({ token: 'other', at: Date.now() }));
    await expect(acquireLock(lock, 'test store')).rejects.toThrow('Timed out waiting for test store lock'); expect(await exists(lock)).toBe(true);
  }, 20_000);
  it('takes over a lock left more than 30 s ago, also one from the future or without a note', async () => {
    const old = Date.now() - STALE_LOCK_MS - 1000;
    for (const at of [old, Date.now() + 3_600_000]) { await writeFile(lock, JSON.stringify({ token: 'dead', at })); await (await acquireLock(lock))(); expect(await exists(lock)).toBe(false); }
    await writeFile(lock, ''); await utimes(lock, old / 1000, old / 1000); await (await acquireLock(lock))(); expect(await exists(lock)).toBe(false);
  });
  it('still lets only one in when many find the same stale lock', async () => {
    await writeFile(lock, JSON.stringify({ token: 'dead', at: 0 })); let inside = 0; let most = 0;
    await Promise.all(Array.from({ length: 12 }, async () => { const release = await acquireLock(lock); inside += 1; most = Math.max(most, inside); await new Promise(resolve => setTimeout(resolve, 4)); inside -= 1; await release(); }));
    expect(most).toBe(1); expect(await readdir(directory)).toEqual([]);
  });
  it('a holder that was taken over does not remove the new lock', async () => {
    const release = await acquireLock(lock); await writeFile(lock, JSON.stringify({ token: 'newer', at: Date.now() })); await release(); expect(await exists(lock)).toBe(true);
  });
  it('a server killed while it writes leaves a whole file and a lock that clears itself', async () => {
    await writeFile(target, '{"version":0}');
    const module = pathToFileURL(path.resolve('apps/web/lib/atomic-file.ts')).href;
    const code = `import { acquireLock, writeFileAtomic } from ${JSON.stringify(module)}; await acquireLock(${JSON.stringify(lock)}); process.stdout.write('locked'); for (let version = 1; ; version++) await writeFileAtomic(${JSON.stringify(target)}, JSON.stringify({ version, filler: 'x'.repeat(2_000_000) }));`;
    const child = spawn(process.execPath, ['--input-type=module', '-e', code], { stdio: ['ignore', 'pipe', 'inherit'] });
    await new Promise<void>((resolve, reject) => { child.stdout.once('data', () => resolve()); child.once('exit', status => reject(new Error(`exited ${status}`))); });
    await new Promise(resolve => setTimeout(resolve, 60));
    const gone = new Promise(resolve => child.once('close', resolve)); child.kill('SIGKILL'); await gone;
    expect(typeof JSON.parse(await readFile(target, 'utf8')).version).toBe('number'); expect(await exists(lock)).toBe(true);
    const release = await acquireLock(lock, 'store', 1); await writeFileAtomic(target, '{"version":"after"}'); await release();
    expect(JSON.parse(await readFile(target, 'utf8'))).toEqual({ version: 'after' }); expect(await exists(lock)).toBe(false);
  }, 20_000);
});
