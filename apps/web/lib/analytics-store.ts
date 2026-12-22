// Owns: the usage counts on disk (.data/analytics/<year-month>.json, folder override WAYFINDING_ANALYTICS_STORE): hourly totals in UTC, month files, the once-a-minute
// write, the write on shutdown and the limits of the public endpoint. Server only.
// Does not own: which events are accepted (app/api/events) or how a report reads them (analytics-report.ts). Contract: docs/mall/analytics.md; decision D120.
import { closeSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { UsageEvent } from './analytics';

/** `hours["2026-12-22T06"]["route-start|B03-GF-G-28|screen"] = 3`. */
export type MonthFile = { schemaVersion: 1; hours: Record<string, Record<string, number>>; dropped: number; /** Made-up numbers from scripts/demo. */ demo?: boolean };

export const FLUSH_MS = 60_000;
/** For everything together: all phones on a mall Wi-Fi can share one address, so there is no limit per address. */
export const MAX_PER_MINUTE = 600;
export const MAX_PER_HOUR = 10_000;

type Buffer_ = { pending: Map<string, MonthFile>; timer?: ReturnType<typeof setTimeout>; minute: [string, number]; hour: [string, number]; hooked: boolean };
// Route handlers are bundled apart, so module state is not shared between them; the process object is.
const shared = globalThis as unknown as { __wayfindingAnalytics?: Buffer_ };
const buffer = (): Buffer_ => shared.__wayfindingAnalytics ??= { pending: new Map(), minute: ['', 0], hour: ['', 0], hooked: false };

export const analyticsEnabled = () => process.env.WAYFINDING_ANALYTICS !== 'off';
export function analyticsDir(): string {
  return process.env.WAYFINDING_ANALYTICS_STORE ? path.resolve(process.env.WAYFINDING_ANALYTICS_STORE) : path.join(process.cwd(), '.data', 'analytics');
}
export const emptyMonth = (): MonthFile => ({ schemaVersion: 1, hours: {}, dropped: 0 });
export const countKey = (event: UsageEvent) => `${event.type}|${event.item}|${event.source}`;

export function mergeMonth(into: MonthFile, from: MonthFile): MonthFile {
  for (const [hour, counts] of Object.entries(from.hours)) {
    const target = into.hours[hour] ??= {};
    for (const [key, count] of Object.entries(counts)) target[key] = (target[key] ?? 0) + count;
  }
  into.dropped += from.dropped;
  if (from.demo) into.demo = true;
  return into;
}

/** null when there is no file. Throws when it cannot be read or is not a month file. */
function readFileMonth(file: string): MonthFile | null {
  let text: string;
  try { text = readFileSync(file, 'utf8'); } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; throw error; }
  const value = JSON.parse(text) as MonthFile;
  if (value?.schemaVersion !== 1 || !value.hours || typeof value.hours !== 'object') throw new SyntaxError('unknown format');
  return { ...value, dropped: Number(value.dropped) || 0 };
}

/** Saved counts of one month plus what is still in memory. A damaged file counts as empty here; flushing sets it aside. */
export function readMonth(month: string): MonthFile {
  const total = emptyMonth();
  try { const saved = readFileMonth(path.join(analyticsDir(), `${month}.json`)); if (saved) mergeMonth(total, saved); } catch (error) { console.error(`Analytics ${month} not readable: ${error}`); }
  const pending = buffer().pending.get(month);
  if (pending) mergeMonth(total, pending);
  return total;
}

/** Writes what is in memory. Synchronous, so it also works while the process ends and two writes never cross. Keeps the counts when a write fails. */
export function flushAnalytics(): void {
  const state = buffer();
  clearTimeout(state.timer); state.timer = undefined;
  for (const [month, pending] of state.pending) {
    const file = path.join(analyticsDir(), `${month}.json`);
    try {
      mkdirSync(analyticsDir(), { recursive: true });
      let saved: MonthFile | null = null;
      try { saved = readFileMonth(file); } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
        // Never write over a damaged file: it stays beside the new one for someone to repair.
        renameSync(file, `${file}.damaged-${Date.now()}`);
      }
      const temporary = `${file}.${process.pid}.tmp`;
      const handle = openSync(temporary, 'w');
      try { writeFileSync(handle, JSON.stringify(mergeMonth(saved ?? emptyMonth(), pending)), 'utf8'); fsyncSync(handle); } finally { closeSync(handle); }
      renameSync(temporary, file);
      state.pending.delete(month);
    } catch (error) { console.error(`Analytics ${month} not saved, will retry: ${error}`); }
  }
  if (state.pending.size) schedule(state);
}

function schedule(state: Buffer_): void {
  if (state.timer) return;
  state.timer = setTimeout(flushAnalytics, FLUSH_MS);
  state.timer.unref?.();
}

function hookShutdown(state: Buffer_): void {
  if (state.hooked) return;
  state.hooked = true;
  process.on('exit', flushAnalytics);
  for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => {
    flushAnalytics();
    // With nobody else listening, our listener would otherwise keep the process alive.
    if (process.listenerCount(signal) === 0) process.kill(process.pid, signal);
  });
}

/** Adds accepted events to the current hour; `rejected` and events over a limit are only counted as dropped. */
export function recordEvents(events: readonly UsageEvent[], rejected = 0, now = new Date()): { kept: number; dropped: number } {
  const state = buffer();
  const iso = now.toISOString(); const hour = iso.slice(0, 13); const minute = iso.slice(0, 16); const month = iso.slice(0, 7);
  if (state.minute[0] !== minute) state.minute = [minute, 0];
  if (state.hour[0] !== hour) state.hour = [hour, 0];
  const room = Math.max(0, Math.min(MAX_PER_MINUTE - state.minute[1], MAX_PER_HOUR - state.hour[1]));
  const kept = events.slice(0, room);
  state.minute[1] += kept.length; state.hour[1] += kept.length;
  const dropped = rejected + events.length - kept.length;
  if (!kept.length && !dropped) return { kept: 0, dropped: 0 };
  let pending = state.pending.get(month);
  if (!pending) state.pending.set(month, pending = emptyMonth());
  pending.dropped += dropped;
  if (kept.length) {
    const counts = pending.hours[hour] ??= {};
    for (const event of kept) counts[countKey(event)] = (counts[countKey(event)] ?? 0) + 1;
  }
  hookShutdown(state); schedule(state);
  return { kept: kept.length, dropped };
}

/** Forgets everything in memory, as a restart would without a last write. Tests only. */
export function resetAnalyticsBuffer(): void {
  const state = buffer();
  clearTimeout(state.timer); state.timer = undefined; state.pending.clear(); state.minute = ['', 0]; state.hour = ['', 0];
}
