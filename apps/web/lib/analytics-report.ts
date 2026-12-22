// Owns: turning the hourly UTC counts into what the Reports tab and the CSV show, in the venue's time zone (D121). Pure apart from nothing: the caller reads the files.
// Does not own: the files (analytics-store.ts) or names on screen for ids (the caller passes them).
import type { EventType, RangeDays } from './analytics';
import type { MonthFile } from './analytics-store';

export type ReportName = { en: string; ar: string };
export type ReportRow = { id: string; name: ReportName; screen: number; phone: number; total: number };
export type ReportCount = { date: string; hour: number; type: EventType; id: string; name: ReportName; source: string; count: number };
export type UsageReport = {
  days: number; from: string; to: string; timeZone: string;
  searched: ReportRow[]; visited: ReportRow[]; qr: ReportRow[]; facilities: ReportRow[];
  /** Sessions by weekday (0 = Sunday) and local hour. */
  hours: number[][];
  totals: Record<EventType, number>;
  /** Events refused since the oldest month read; not limited to the range. */
  dropped: number;
  demo: boolean; enabled: boolean;
};

function localParts(timeZone: string) {
  const format = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit' });
  return (instant: Date) => {
    const part = Object.fromEntries(format.formatToParts(instant).map(item => [item.type, item.value]));
    return { date: `${part.year}-${part.month}-${part.day}`, hour: Number(part.hour) };
  };
}
const shiftDays = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** The UTC months that can hold a count of the last `days` local days. */
export function reportMonths(days: RangeDays, now: Date): string[] {
  const months = new Set<string>();
  for (let back = days + 2; back >= -1; back--) months.add(new Date(now.getTime() - back * 86_400_000).toISOString().slice(0, 7));
  return [...months];
}

export function buildReport(files: readonly MonthFile[], options: { days: RangeDays; now: Date; timeZone: string; names: ReadonlyMap<string, ReportName>; enabled?: boolean }): { report: UsageReport; counts: ReportCount[] } {
  const { days, now, timeZone, names } = options;
  const local = localParts(timeZone);
  const to = local(now).date; const from = shiftDays(to, 1 - days);
  const totals: UsageReport['totals'] = { 'place-from-search': 0, 'route-start': 0, 'qr-scan': 0, handoff: 0, facility: 0, session: 0 };
  const hours = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  const rows = new Map<string, ReportRow>();
  const counts: ReportCount[] = [];
  const nameOf = (id: string): ReportName => names.get(id) ?? { en: id, ar: id };
  for (const file of files) for (const [utcHour, hourCounts] of Object.entries(file.hours)) {
    const instant = new Date(`${utcHour}:00:00Z`);
    if (Number.isNaN(instant.getTime())) continue;
    const at = local(instant);
    if (at.date < from || at.date > to) continue;
    for (const [key, count] of Object.entries(hourCounts)) {
      const [type, id, source] = key.split('|') as [EventType, string, 'screen' | 'phone'];
      if (!(type in totals) || (source !== 'screen' && source !== 'phone') || !Number.isFinite(count)) continue;
      totals[type] += count;
      counts.push({ date: at.date, hour: at.hour, type, id, name: id ? nameOf(id) : { en: '', ar: '' }, source, count });
      if (type === 'session') { hours[new Date(`${at.date}T00:00:00Z`).getUTCDay()][at.hour] += count; continue; }
      const rowKey = `${type}|${id}`;
      let row = rows.get(rowKey);
      if (!row) rows.set(rowKey, row = { id, name: nameOf(id), screen: 0, phone: 0, total: 0 });
      row[source] += count; row.total += count;
    }
  }
  const list = (type: EventType) => [...rows].filter(([key]) => key.startsWith(`${type}|`)).map(([, row]) => row).sort((a, b) => b.total - a.total || a.id.localeCompare(b.id));
  counts.sort((a, b) => a.date.localeCompare(b.date) || a.hour - b.hour || a.type.localeCompare(b.type) || a.id.localeCompare(b.id) || a.source.localeCompare(b.source));
  return {
    report: { days, from, to, timeZone, searched: list('place-from-search'), visited: list('route-start'), qr: list('qr-scan'), facilities: list('facility'), hours, totals,
      dropped: files.reduce((sum, file) => sum + file.dropped, 0), demo: files.some(file => file.demo), enabled: options.enabled ?? true },
    counts,
  };
}

/** A cell a spreadsheet will not run as a formula. */
const cell = (value: string | number) => { const text = String(value); const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text; return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
/** With a byte order mark, so Excel reads the Arabic names. */
export function reportCsv(counts: readonly ReportCount[], demo: boolean): string {
  const lines = [['date', 'hour', 'type', 'id', 'name_en', 'name_ar', 'source', 'count', ...(demo ? ['note'] : [])],
    ...counts.map(row => [row.date, row.hour, row.type, row.id, row.name.en, row.name.ar, row.source, row.count, ...(demo ? ['DEMO made-up data'] : [])])];
  return `\uFEFF${lines.map(line => line.map(cell).join(',')).join('\r\n')}\r\n`;
}
