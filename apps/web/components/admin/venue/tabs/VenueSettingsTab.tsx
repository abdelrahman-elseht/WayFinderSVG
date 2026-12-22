'use client';
// Owns: the "Venue settings" tab of the CMS: idle time, the language a screen returns to, the ad switches, the public address, the time zone, the name of the offers tab, and the list of screens with when each was last seen.
// Draft, saving and publishing come from useVenueCms() (../venue-cms.tsx); rules of the data are in lib/venue/settings.ts.
import { useId, useState, type ReactNode } from 'react';
import type { VenueSettings } from '../../../../lib/venue';
import { IDLE_SECONDS_MAX, IDLE_SECONDS_MIN } from '../../../../lib/venue/settings';
import { codesAtRisk } from '../../../../lib/print-code';
import { Bi, BiNote } from '../../CmsFields';
import type { VenueTab } from '../venue-tab';
import { useVenueCms } from '../venue-cms';

const QUIET_MS = 15 * 60_000;

function Field({ label, help, error, children }: { label: ReactNode; help?: ReactNode; error?: string; children: (ids: { id: string; describedBy: string }) => ReactNode }) {
  const id = useId();
  return <div className="venue-field"><label htmlFor={id}>{label}</label>{children({ id, describedBy: `${id}-help` })}
    <div className="venue-help" id={`${id}-help`}>{help}{error && <p className="cms-field-error" role="alert">{error}</p>}</div></div>;
}

function Panel() {
  const { draft, published, edit, problems, screens, now, listeningSince, passwordIsShort } = useVenueCms();
  const settings = draft.settings; const atRisk = codesAtRisk(published, settings.publicBaseUrl);
  const set = <K extends keyof VenueSettings>(key: K, value: VenueSettings[K]) => edit('settings', current => ({ ...current, [key]: value }));
  const problem = (field: string) => problems.find(item => item.section === 'settings' && item.field === field)?.message;
  // Kept as typed, so a number being retyped is not forced to a valid one after each key.
  const [seconds, setSeconds] = useState(String(settings.idleSeconds));
  const secondsOk = /^\d+$/.test(seconds) && Number(seconds) >= IDLE_SECONDS_MIN && Number(seconds) <= IDLE_SECONDS_MAX;
  const placed = new Map(published.points.filter(point => point.screenId).map(point => [point.screenId!, point]));
  const rows = [...new Set([...placed.keys(), ...screens.map(screen => screen.id)])].sort();
  const minutes = (ms: number) => Math.max(0, Math.round(ms / 60_000));

  return <div className="venue-panel" data-testid="venue-settings">
    <h2><Bi en="Venue settings" ar="إعدادات المكان" /></h2>
    <BiNote className="cms-note" en="Shops, points, ads, offers and these settings share one draft and one Publish button, in the bar above." ar="المحلات والنقاط والإعلانات والعروض وهذه الإعدادات لها مسودة واحدة وزر نشر واحد في الشريط أعلاه." />
    {passwordIsShort && <BiNote className="cms-callout venue-password" en="The admin password is short. Use at least 12 characters: change WAYFINDING_ADMIN_PASSWORD on the server and restart it. A server on the internet refuses a shorter one." ar="كلمة مرور الإدارة قصيرة. استخدم 12 حرفًا على الأقل: غيّر WAYFINDING_ADMIN_PASSWORD على الخادم وأعد تشغيله. الخادم المتاح على الإنترنت يرفض كلمة أقصر." />}
    <div className="venue-fields">
      <Field label={<Bi en="Reset a screen after (seconds)" ar="إعادة ضبط الشاشة بعد (ثانية)" />} error={secondsOk ? problem('idleSeconds') : `Whole number from ${IDLE_SECONDS_MIN} to ${IDLE_SECONDS_MAX} / رقم صحيح من ${IDLE_SECONDS_MIN} إلى ${IDLE_SECONDS_MAX}`}
        help={<BiNote en="Counted from the last touch, or from when the route reaches the destination." ar="تُحسب من آخر لمسة، أو من وصول المسار إلى الوجهة." />}>
        {({ id, describedBy }) => <input id={id} aria-describedby={describedBy} aria-invalid={!secondsOk} type="number" inputMode="numeric" min={IDLE_SECONDS_MIN} max={IDLE_SECONDS_MAX} step={1} value={seconds} data-testid="venue-idle-seconds"
          onChange={event => { const text = event.target.value; setSeconds(text); if (/^\d+$/.test(text) && Number(text) >= IDLE_SECONDS_MIN && Number(text) <= IDLE_SECONDS_MAX) set('idleSeconds', Number(text)); }} onBlur={() => { if (!secondsOk) setSeconds(String(settings.idleSeconds)); }} />}
      </Field>
      <Field label={<Bi en="Language after a reset" ar="اللغة بعد إعادة الضبط" />}>
        {({ id }) => <select id={id} value={settings.defaultLanguage} data-testid="venue-language" onChange={event => set('defaultLanguage', event.target.value as VenueSettings['defaultLanguage'])}><option value="en">English</option><option value="ar">العربية</option></select>}
      </Field>
      <Field label={<Bi en="Public address of the map" ar="عنوان الخريطة على الإنترنت" />} error={problem('publicBaseUrl')}
        help={<><BiNote en="Printed inside QR codes, for example https://maps.example.com. Use a domain name, never an IP address: printed codes stop working when the address changes." ar="يُطبع داخل أكواد QR، مثل https://maps.example.com. استخدم اسم نطاق وليس عنوان IP، لأن الأكواد المطبوعة تتوقف إذا تغيّر العنوان." />{!settings.publicBaseUrl && <BiNote className="venue-warn" en="While this is empty, QR codes are hidden." ar="أكواد QR مخفية ما دام هذا الحقل فارغًا." />}
          {atRisk > 0 && <div role="alert" data-testid="venue-codes-at-risk"><BiNote className="venue-warn" en={`Publishing this change stops every code already printed (${atRisk} point(s) have one). They would have to be printed again.`} ar={`نشر هذا التغيير يوقف كل الأكواد المطبوعة (${atRisk} نقطة عليها كود)، ويلزم طباعتها من جديد.`} /></div>}</>}>
        {({ id, describedBy }) => <input id={id} aria-describedby={describedBy} type="url" dir="ltr" value={settings.publicBaseUrl ?? ''} placeholder="https://maps.example.com" data-testid="venue-public-url" onChange={event => set('publicBaseUrl', event.target.value.trim().replace(/\/+$/, '') || null)} />}
      </Field>
      <Field label={<Bi en="Time zone" ar="المنطقة الزمنية" />} error={problem('timeZone')} help={<BiNote en="Decides when an offer's day starts and ends, and the hours in reports." ar="تحدد بداية يوم العرض ونهايته وساعات التقارير." />}>
        {({ id, describedBy }) => <input id={id} aria-describedby={describedBy} dir="ltr" value={settings.timeZone} data-testid="venue-time-zone" onChange={event => set('timeZone', event.target.value)} />}
      </Field>
      <Field label={<Bi en="Name of the offers tab (English)" ar="اسم قسم العروض (بالإنجليزية)" />} error={problem('offersLabel')}>
        {({ id }) => <input id={id} maxLength={30} value={settings.offersLabel.en} onChange={event => set('offersLabel', { ...settings.offersLabel, en: event.target.value })} />}
      </Field>
      <Field label={<Bi en="Name of the offers tab (Arabic)" ar="اسم قسم العروض (بالعربية)" />}>
        {({ id }) => <input id={id} dir="rtl" lang="ar" maxLength={30} value={settings.offersLabel.ar} onChange={event => set('offersLabel', { ...settings.offersLabel, ar: event.target.value })} />}
      </Field>
      <label className="venue-switch"><input type="checkbox" role="switch" checked={settings.adsEnabled} data-testid="venue-ads" onChange={event => set('adsEnabled', event.target.checked)} /><Bi en="Show ads on idle screens" ar="عرض الإعلانات على الشاشات غير المستخدمة" /></label>
      <label className="venue-switch"><input type="checkbox" role="switch" checked={settings.adsOnPhones} data-testid="venue-ads-phones" onChange={event => set('adsOnPhones', event.target.checked)} /><Bi en="Show a small ad on phones" ar="عرض إعلان صغير على الهواتف" /></label>
    </div>
    <h3><Bi en="Screens" ar="الشاشات" /></h3>
    {rows.length ? <ul className="venue-screens" data-testid="venue-screens">{rows.map(id => {
      const seen = screens.find(screen => screen.id === id)?.lastSeen; const quiet = seen === undefined ? now - listeningSince > QUIET_MS : now - seen > QUIET_MS;
      const point = placed.get(id);
      return <li key={id} data-quiet={quiet || undefined}><strong dir="ltr">{id}</strong><span>{point ? <Bi en={point.name.en} ar={point.name.ar} /> : <Bi en="No point on the map yet" ar="ليس لها نقطة على الخريطة بعد" />}</span>
        <span>{seen === undefined ? <Bi en={`Not seen since the server started ${minutes(now - listeningSince)} min ago`} ar={`لم تظهر منذ تشغيل الخادم قبل ${minutes(now - listeningSince)} دقيقة`} /> : quiet ? <Bi en={`Not seen for ${minutes(now - seen)} minutes`} ar={`لم تظهر منذ ${minutes(now - seen)} دقيقة`} /> : <Bi en={`Seen ${minutes(now - seen)} min ago`} ar={`ظهرت قبل ${minutes(now - seen)} دقيقة`} />}</span></li>;
    })}</ul> : <BiNote en="No screen has reported yet. A screen is a page opened with ?screen= and a short name, for example /?screen=entrance." ar="لم تتصل أي شاشة بعد. الشاشة هي صفحة تُفتح بإضافة ?screen= واسم قصير، مثل ‎/?screen=entrance." />}
  </div>;
}

export const venueSettingsTab: VenueTab = { id: 'venue', label: { en: 'Venue settings', ar: 'إعدادات المكان' }, ready: true, sections: ['settings'], Panel };
