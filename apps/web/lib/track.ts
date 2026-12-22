// Owns: the only place in the client that sends usage events (T603). Events wait a moment, go in one small batch and are forgotten if that fails:
// counting never delays the page and never shows an error. Client safe.
import { MAX_BATCH, type EventSource, type EventType, type UsageEvent } from './analytics';
import { publishedId } from './places';

export const SEND_AFTER_MS = 2000;
const URL_PATH = '/api/events';
let source: EventSource | null = null;
let queue: UsageEvent[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
let listening = false;

function send(leaving: boolean): void {
  clearTimeout(timer); timer = undefined;
  while (queue.length) {
    const body = JSON.stringify({ events: queue.splice(0, MAX_BATCH) });
    try {
      if (leaving && typeof navigator.sendBeacon === 'function') navigator.sendBeacon(URL_PATH, new Blob([body], { type: 'application/json' }));
      else void fetch(URL_PATH, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true, credentials: 'omit' })?.catch(() => {});
    } catch { /* counting is never worth an error */ }
  }
}

/** Screen or visitor's phone. Nothing is counted before the page knows which it is. */
export function setTrackSource(value: EventSource | null): void {
  source = value;
  if (value && !listening && typeof window !== 'undefined') { listening = true; window.addEventListener('pagehide', () => send(true)); }
}

/** `item` may be the page's own id of a place: a point then goes by its published id, the only one the endpoint accepts. */
export function track(type: EventType, item = ''): void {
  if (!source) return;
  queue.push({ type, item: publishedId(item), source });
  timer ??= setTimeout(() => send(false), SEND_AFTER_MS);
}

/** Tests only. */
export function resetTracking(): void { clearTimeout(timer); timer = undefined; queue = []; source = null; }
