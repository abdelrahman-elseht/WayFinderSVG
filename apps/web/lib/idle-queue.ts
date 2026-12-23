// Owns: one cooperative idle-time work queue for the kiosk (floor warm-up, route preparation). Browser only.
// Does not own: what the work is (map-render/floorWarmup.ts, WayfindingApp.tsx, floor-bundle-prefetch.ts).
// A job runs in slices: `step(timeRemaining)` returns true when finished, false when it wants another slice.
// A slice is only started while the browser reports idle time, so playback frames and taps are not delayed by more than one slice.
export interface IdleJob { key: string; step(timeRemaining: () => number): boolean }

type IdleApi = { requestIdleCallback?: (cb: (deadline: { timeRemaining(): number; didTimeout: boolean }) => void, options?: { timeout: number }) => number };
const MIN_SLICE_MS = 3;
const queue: IdleJob[] = [];
let scheduled = false;
let paused = false;

function pump(deadline: { timeRemaining(): number; didTimeout: boolean }) {
  scheduled = false;
  // A timed-out callback gets no idle time; give it one minimal slice so queued work cannot starve.
  const remaining = () => (deadline.didTimeout ? MIN_SLICE_MS : deadline.timeRemaining());
  while (queue.length && !paused && remaining() >= MIN_SLICE_MS) {
    const job = queue[0];
    let done = true;
    try { done = job.step(remaining); } catch { done = true; }
    if (done) { const at = queue.indexOf(job); if (at >= 0) queue.splice(at, 1); }
    if (deadline.didTimeout) break;
  }
  if (queue.length && !paused) schedule();
}

function schedule() {
  if (scheduled || typeof window === 'undefined') return;
  scheduled = true;
  const api = window as unknown as IdleApi;
  if (api.requestIdleCallback) api.requestIdleCallback(pump, { timeout: 2000 });
  // The clock must really run out: a job that waits for a download returns false, and with a fixed 8 ms here the loop never ended and froze the page (browsers without requestIdleCallback).
  else window.setTimeout(() => { const end = performance.now() + 8; pump({ timeRemaining: () => end - performance.now(), didTimeout: false }); }, 32);
}

/** Queue a job; a job with a key already queued is ignored. `front` puts it ahead of the rest (used for the floor the visitor is heading to). */
export function enqueueIdle(job: IdleJob, front = false) {
  if (queue.some(item => item.key === job.key)) { if (front) moveToFront(job.key); return; }
  if (front) queue.unshift(job); else queue.push(job);
  schedule();
}

/** Moves every queued job whose key starts with `prefix` ahead of the others, keeping their order. */
export function moveToFront(prefix: string) {
  const first = queue.filter(job => job.key.startsWith(prefix));
  if (!first.length) return;
  queue.splice(0, queue.length, ...first, ...queue.filter(job => !job.key.startsWith(prefix)));
}

export function cancelIdle(prefix: string) {
  for (let i = queue.length - 1; i >= 0; i--) if (queue[i].key.startsWith(prefix)) queue.splice(i, 1);
}

/** Test hook: true while jobs are waiting. */
export const idleQueueSize = () => queue.length;
export function setIdleQueuePaused(value: boolean) { paused = value; if (!value && queue.length) schedule(); }
