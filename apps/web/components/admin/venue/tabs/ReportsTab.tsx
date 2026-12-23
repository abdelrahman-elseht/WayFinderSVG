'use client';
// Owns: the "Reports" tab of the CMS (feature 6, T604): most searched, most visited, top QR points, quick buttons, the hour-by-weekday grid, ranges and the CSV link.
// Does not own: the counts or how they add up (/api/admin/reports, lib/analytics-report.ts). Reads only: nothing here is part of the venue draft.
import { useEffect, useState } from 'react';
import type { ReportRow, UsageReport } from '../../../../lib/analytics-report';
import { RANGE_DAYS, type RangeDays } from '../../../../lib/analytics';
import { useSay } from '../../studio/language';
import { Segmented } from '../../studio/Steps';
import type { VenueTab } from '../venue-tab';
import './reports-tab.css';

const WEEK = [6, 0, 1, 2, 3, 4, 5];
const DAY = [['Sun', 'الأحد'], ['Mon', 'الإثنين'], ['Tue', 'الثلاثاء'], ['Wed', 'الأربعاء'], ['Thu', 'الخميس'], ['Fri', 'الجمعة'], ['Sat', 'السبت']] as const;
const FACILITY: Record<string, [string, string]> = { atm: ['ATM', 'ماكينة صراف'], exit: ['Exit', 'مخرج'], security: ['Security', 'الأمن'], info: ['Information', 'الاستعلامات'], 'toilet-men': ['Toilets (men)', 'دورة مياه رجال'], 'toilet-women': ['Toilets (women)', 'دورة مياه سيدات'], prayer: ['Prayer room', 'مصلى'] };
const SHOWN = 15;

function List({ title, rows, testId }: { title: string; rows: ReportRow[]; testId: string }) {
  const { language, say } = useSay();
  const most = rows[0]?.total || 1;
  return <section className="reports-list" data-testid={testId}>
    <h3>{title}</h3>
    {rows.length ? <table><thead><tr><th scope="col">{say('Place', 'المكان')}</th><th scope="col">{say('Screens', 'الشاشات')}</th><th scope="col">{say('Phones', 'الهواتف')}</th><th scope="col">{say('Total', 'الإجمالي')}</th></tr></thead>
      <tbody>{rows.slice(0, SHOWN).map(row => <tr key={row.id}><th scope="row"><bdi>{row.name[language] || row.name.en || row.id}</bdi><i aria-hidden="true" style={{ width: `${row.total / most * 100}%` }} /></th><td>{row.screen}</td><td>{row.phone}</td><td><strong>{row.total}</strong></td></tr>)}</tbody></table>
      : <p className="st-help">{say('Nothing in this period.', 'لا يوجد شيء في هذه الفترة.')}</p>}
  </section>;
}

export function ReportsView() {
  const { language, say } = useSay();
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

  const empty = !!report && [...Object.values(report.totals), ...report.hours.flat()].every(count => !count) && ![report.searched, report.visited, report.qr, facilities].some(rows => rows.length);

  return <div className="studio reports" data-testid="venue-reports" data-page="reports" dir={language === 'ar' ? 'rtl' : 'ltr'} lang={language}>
    {report?.demo && <p className="reports-demo" role="status" data-testid="reports-demo">{say('DEMO: these numbers are made up.', 'تجريبي: هذه الأرقام غير حقيقية.')}</p>}
    {report && !report.enabled && <p className="st-warn">{say('Counting is switched off on this server.', 'العدّ متوقف على هذا الخادم.')}</p>}
    <div className="reports-bar">
      <Segmented label={say('Range', 'الفترة')} value={String(days)} onChange={value => setDays(Number(value) as RangeDays)} options={RANGE_DAYS.map(value => ({ value: String(value), label: say(`${value} days`, `${value} يومًا`) }))} />
      <button type="button" className="st-btn" onClick={() => setAsked(value => value + 1)}>{say('Refresh', 'تحديث')}</button>
      <a className="st-btn reports-csv" href={`/api/admin/reports?days=${days}&format=csv`} download>{say('Download CSV', 'تنزيل CSV')}</a>
    </div>
    {error && <p className="st-error" role="alert">{error}</p>}
    {!report ? !error && <p className="st-help" role="status">{say('Loading…', 'جارٍ التحميل…')}</p> : <>
      <p className="st-help reports-period" data-testid="reports-period"><bdi>{report.from}</bdi> {language === 'ar' ? '←' : '→'} <bdi>{report.to}</bdi> · <bdi>{report.timeZone}</bdi></p>
      <dl className="reports-totals" data-testid="reports-totals">
        <div><dt>{say('Visits', 'الزيارات')}</dt><dd>{report.totals.session}</dd></div>
        <div><dt>{say('Routes started', 'مسارات بدأت')}</dt><dd>{report.totals['route-start']}</dd></div>
        <div><dt>{say('Searches opened', 'نتائج بحث فُتحت')}</dt><dd>{report.totals['place-from-search']}</dd></div>
        <div><dt>{say('QR scans', 'مسح أكواد QR')}</dt><dd>{report.totals['qr-scan']}</dd></div>
        <div><dt>{say('Routes sent to phones', 'مسارات فُتحت على الهاتف')}</dt><dd>{report.totals.handoff}</dd></div>
      </dl>
      {empty ? <p className="reports-empty" data-testid="reports-empty">{say('Nothing has been counted in this period. Numbers appear after visitors use a screen or a phone.', 'لم يُحتسب شيء في هذه الفترة. تظهر الأرقام بعد أن يستخدم الزوار شاشة أو هاتفًا.')}</p> : <>
        <div className="reports-lists">
          <List title={say('Most searched', 'الأكثر بحثًا')} rows={report.searched} testId="reports-searched" />
          <List title={say('Most visited', 'الأكثر توجهًا إليه')} rows={report.visited} testId="reports-visited" />
          <List title={say('Top QR points', 'أكثر نقاط QR استخدامًا')} rows={report.qr} testId="reports-qr" />
          <List title={say('Quick buttons', 'الأزرار السريعة')} rows={facilities} testId="reports-facilities" />
        </div>
        <h3>{say('Busy times (visits by day and hour)', 'أوقات الزحمة (الزيارات حسب اليوم والساعة)')}</h3>
        <div className="reports-grid" tabIndex={0} dir="ltr" data-testid="reports-hours"><table aria-label={say('Visits by day and hour', 'الزيارات حسب اليوم والساعة')}>
          <thead><tr><td />{report.hours[0].map((_, hour) => <th key={hour} scope="col">{hour}</th>)}</tr></thead>
          <tbody>{WEEK.map(day => <tr key={day}><th scope="row" dir="auto">{DAY[day][language === 'ar' ? 1 : 0]}</th>{report.hours[day].map((count, hour) => <td key={hour} data-strong={count / peak > .55 || undefined} style={count ? { backgroundColor: `color-mix(in srgb, var(--sel) ${Math.round(count / peak > .55 ? 70 + 30 * count / peak : 10 + 70 * count / peak)}%, var(--white))` } : undefined} title={`${DAY[day][language === 'ar' ? 1 : 0]} ${hour}:00 — ${count}`}>{count || ''}</td>)}</tr>)}</tbody>
        </table></div>
      </>}
      {report.dropped > 0 && <p className="st-help" data-testid="reports-dropped">{say(`${report.dropped} events were refused (unknown id, or over the limit) in the months read.`, `رُفض ${report.dropped} حدثًا (معرّف غير معروف أو تجاوز الحد) خلال الشهور المقروءة.`)}</p>}
    </>}
    <p className="st-help reports-privacy">{say('Counts only: no names, addresses or typed words are kept. The page that sends them is public, so use these numbers to guide decisions, not for billing.', 'أعداد فقط: لا تُحفظ أسماء أشخاص أو عناوين أو كلمات مكتوبة. الصفحة التي ترسلها عامة، لذلك الأرقام للاسترشاد وليست للمحاسبة.')}</p>
  </div>;
}

export const reportsTab: VenueTab = { id: 'reports', label: { en: 'Reports', ar: 'التقارير' }, ready: true, sections: [], steps: true, ownActions: true, Panel: ReportsView };
