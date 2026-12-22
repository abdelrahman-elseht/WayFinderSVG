// @vitest-environment jsdom
// Covers apps/web/lib/idle-queue.ts in a browser without requestIdleCallback (jsdom has none either).
import { afterEach, expect, it } from 'vitest';
import { cancelIdle, enqueueIdle, idleQueueSize } from '../../apps/web/lib/idle-queue';

afterEach(() => cancelIdle(''));
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

it('a job that waits for something gives the page back between slices, and finishes later', async () => {
  let ready = false; let steps = 0;
  // Without a limit of its own the old loop never returned; the throw keeps a failure from hanging the test run.
  enqueueIdle({ key: 'waits', step: () => { if (++steps > 5_000_000) throw new Error('never gave the page back'); return ready; } });
  await wait(60);
  expect(steps).toBeGreaterThan(0); expect(idleQueueSize()).toBe(1);
  ready = true;
  await wait(120);
  expect(idleQueueSize()).toBe(0);
});
