'use client';
// Owns: the "Reports" tab of the CMS (feature 6, T604): most searched, most visited, top QR points, quick buttons, the hour-by-weekday grid, ranges and the CSV link.
// Does not own: the counts or how they add up (/api/admin/reports, lib/analytics-report.ts). Reads only: nothing here is part of the venue draft.
import { useEffect, useState } from 'react';
import type { ReportRow, UsageReport } from '../../../../lib/analytics-report';
import { RANGE_DAYS, type RangeDays } from '../../../../lib/analytics';
import { Bi, BiNote } from '../../CmsFields';
import type { VenueTab } from '../venue-tab';
import './reports-tab.css';

const WEEK = [6, 0, 1, 2, 3, 4, 5];
const DAY = [['Sun', 'الأحد'], ['Mon', 'الإثنين'], ['Tue', 'الثلاثاء'], ['Wed', 'الأربعاء'], ['Thu', 'الخميس'], ['Fri', 'الجمعة'], ['Sat', 'السبت']] as const;
const FACILITY: Record<string, [string, string]> = { atm: ['ATM', 'ماكينة صراف'], exit: ['Exit', 'مخرج'], security: ['Security', 'الأمن'], info: ['Information', 'الاستعلامات'], 'toilet-men': ['Toilets (men)', 'دورة مياه رجال'], 'toilet-women': ['Toilets (women)', 'دورة مياه سيدات'], prayer: ['Prayer room', 'مصلى'] };
const SHOWN = 15;

function List({ en, ar, rows, testId }: { en: string; ar: string; rows: ReportRow[]; testId: string }) {
  const most = rows[0]?.total || 1;
  return <section className="reports-list" data-testid={testId}>
    <h3><Bi en={en} ar={ar} /></h3>
    {rows.length ? <table><thead><tr><th scope="col"><Bi en="Place" ar="المكان" /></th><th scope="col"><Bi en="Screens" ar="الشاشات" /></th><th scope="col"><Bi en="Phones" ar="الهواتف" /></th><th scope="col"><Bi en="Total" ar="الإجمالي" /></th></tr></thead>
      <tbody>{rows.slice(0, SHOWN).map(row => <tr key={row.id}><th scope="row"><Bi en={row.name.en || row.id} ar={row.name.ar || row.id} /><i aria-hidden="true" style={{ width: `${row.total / most * 100}%` }} /></th><td>{row.screen}</td><td>{row.phone}</td><td><strong>{row.total}</strong></td></tr>)}</tbody></table>
      : <BiNote en="Nothing in this period." ar="لا يوجد شيء في هذه الفترة." />}
  </section>;
}

export function ReportsView() {
  const [days, setDays] = useState<RangeDays>(7);
  const [report, setReport] = useState<UsageReport | null>(null);
  const [error, setError] = useState('');
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    let stale = false; setError('');
    fetch(`/api/admin/reports?days=${days}`, { cache: 'no-store' })
      .then(async response => { if (!response.ok) throw new Error(`Request failed (${response.status})`); return await response.json() as UsageReport; })
      .then(value => { if (!stale) setReport(value); })
      .catch(reason => { if (!stale) { setReport(null); setError(reason instanceof Error ? reason.message : String(reason)); } });
    return () => { stale = true; };
  }, [days, asked]);
  const peak = report ? Math.max(1, ...report.hours.flat()) : 1;
  const facilities = report?.facilities.map(row => ({ ...row, name: FACILITY[row.id] ? { en: FACILITY[row.id][0], ar: FACILITY[row.id][1] } : row.name })) ?? [];

  return <div className="venue-panel reports" data-testid="venue-reports">
    <h2><Bi en="Reports" ar="التقارير" /></h2>
    <BiNote className="cms-note" en="Counts only: no names, addresses or typed words are kept. The page that sends them is public, so use these numbers to guide decisions, not for billing." ar="أعداد فقط: لا تُحفظ أسماء أشخاص أو عناوين أو كلمات مكتوبة. الصفحة التي ترسلها عامة، لذلك الأرقام للاسترشاد وليست للمحاسبة." />
    {report?.demo && <p className="cms-callout reports-demo" role="status" data-testid="reports-demo"><Bi en="DEMO: these numbers are made up." ar="تجريبي: هذه الأرقام غير حقيقية." /></p>}
    {report && !report.enabled && <p className="cms-callout"><Bi en="Counting is switched off on this server." ar="العدّ متوقف على هذا الخادم." /></p>}
    <div className="reports-bar">
      <div role="group" aria-label="Range / الفترة" className="reports-range">{RANGE_DAYS.map(value => <button key={value} type="button" aria-pressed={days === value} onClick={() => setDays(value)}><Bi en={`${value} days`} ar={`${value} يومًا`} /></button>)}</div>
      <button type="button" onClick={() => setAsked(value => value + 1)}><Bi en="Refresh" ar="تحديث" /></button>
      <a className="reports-csv" href={`/api/admin/reports?days=${days}&format=csv`} download><Bi en="Download CSV" ar="تنزيل CSV" /></a>
    </div>
    {error && <p className="cms-field-error" role="alert">{error}</p>}
    {!report ? !error && <BiNote en="Loading…" ar="جارٍ التحميل…" /> : <>
      <p className="reports-period" data-testid="reports-period"><bdi>{report.from}</bdi> → <bdi>{report.to}</bdi> · <bdi>{report.timeZone}</bdi></p>
      <dl className="reports-totals" data-testid="reports-totals">
        <div><dt><Bi en="Visits" ar="الزيارات" /></dt><dd>{report.totals.session}</dd></div>
        <div><dt><Bi en="Routes started" ar="مسارات بدأت" /></dt><dd>{report.totals['route-start']}</dd></div>
        <div><dt><Bi en="Searches opened" ar="نتائج بحث فُتحت" /></dt><dd>{report.totals['place-from-search']}</dd></div>
        <div><dt><Bi en="QR scans" ar="مسح أكواد QR" /></dt><dd>{report.totals['qr-scan']}</dd></div>
        <div><dt><Bi en="Routes sent to phones" ar="مسارات فُتحت على الهاتف" /></dt><dd>{report.totals.handoff}</dd></div>
      </dl>
      <div className="reports-lists">
        <List en="Most searched" ar="الأكثر بحثًا" rows={report.searched} testId="reports-searched" />
        <List en="Most visited" ar="الأكثر توجهًا إليه" rows={report.visited} testId="reports-visited" />
        <List en="Top QR points" ar="أكثر نقاط QR استخدامًا" rows={report.qr} testId="reports-qr" />
        <List en="Quick buttons" ar="الأزرار السريعة" rows={facilities} testId="reports-facilities" />
      </div>
      <h3><Bi en="Busy times (visits by day and hour)" ar="أوقات الزحمة (الزيارات حسب اليوم والساعة)" /></h3>
      <div className="reports-grid" tabIndex={0} dir="ltr" data-testid="reports-hours"><table>
        <thead><tr><td />{report.hours[0].map((_, hour) => <th key={hour} scope="col">{hour}</th>)}</tr></thead>
        <tbody>{WEEK.map(day => <tr key={day}><th scope="row"><Bi en={DAY[day][0]} ar={DAY[day][1]} /></th>{report.hours[day].map((count, hour) => <td key={hour} data-strong={count / peak > .55 || undefined} style={count ? { backgroundColor: `rgba(0,110,112,${(.12 + .88 * count / peak).toFixed(2)})` } : undefined} title={`${DAY[day][0]} ${hour}:00 — ${count}`}>{count || ''}</td>)}</tr>)}</tbody>
      </table></div>
      {report.dropped > 0 && <p className="venue-help" data-testid="reports-dropped"><Bi en={`${report.dropped} events were refused (unknown id, or over the limit) in the months read.`} ar={`رُفض ${report.dropped} حدثًا (معرّف غير معروف أو تجاوز الحد) خلال الشهور المقروءة.`} /></p>}
    </>}
  </div>;
}

export const reportsTab: VenueTab = { id: 'reports', label: { en: 'Reports', ar: 'التقارير' }, ready: true, sections: [], Panel: ReportsView };
