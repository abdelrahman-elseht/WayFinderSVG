'use client';
// Owns: the "Settings" page of the CMS, two steps: the public address, the name of the offers button, what a screen does when nobody touches it, the list of screens
// with when each was last seen, the time zone, the ad switches and the password warning; then check and publish. One setting is open at a time.
// Draft, saving and publishing come from useVenueCms() (../venue-cms.tsx); rules of the data are in lib/venue/settings.ts.
import { useState } from 'react';
import { getDirection } from '@wayfinding/i18n';
import { stableText, type VenueSettings } from '../../../../lib/venue';
import { IDLE_SECONDS_MAX, IDLE_SECONDS_MIN } from '../../../../lib/venue/settings';
import { codesAtRisk } from '../../../../lib/print-code';
import { Finish, Row, Step, Switch } from '../../studio/Steps';
import { Pair } from '../../studio/Fields';
import { useSay } from '../../studio/language';
import type { VenueTab } from '../venue-tab';
import { useVenueCms } from '../venue-cms';
import '../../two-steps.css';

const QUIET_MS = 15 * 60_000;
/** Each setting: its field in the draft, and how "You changed" names it. */
const NAMES: [keyof VenueSettings, string, string][] = [
  ['publicBaseUrl', 'the public address', 'العنوان العام'], ['offersLabel', 'the name of the offers button', 'اسم زر العروض'], ['idleSeconds', 'the time before a screen starts again', 'المدة قبل أن تبدأ الشاشة من جديد'],
  ['defaultLanguage', 'the language after that', 'اللغة بعد ذلك'], ['timeZone', 'the time zone', 'المنطقة الزمنية'], ['adsEnabled', 'ads on idle screens', 'إعلانات الشاشات غير المستخدمة'], ['adsOnPhones', 'ads on phones', 'إعلانات الهواتف'],
];

function Panel({ hold }: { hold?: () => boolean }) {
  const { language, say } = useSay();
  const { draft, published, edit, problems, screens, now, listeningSince, passwordIsShort, save, publish, busy, unsaved, unpublished, status, error } = useVenueCms();
  const settings = draft.settings; const atRisk = codesAtRisk(published, settings.publicBaseUrl);
  const set = <K extends keyof VenueSettings>(key: K, value: VenueSettings[K]) => edit('settings', current => ({ ...current, [key]: value }));
  const problem = (field: string) => problems.find(item => item.section === 'settings' && item.field === field)?.message;
  const [open, setOpen] = useState('');
  const row = (name: string) => ({ testid: `venue-row-${name}`, open: open === name, onToggle: () => setOpen(current => current === name ? '' : name) });
  // Kept as typed, so a number being retyped is not forced to a valid one after each key.
  const [seconds, setSeconds] = useState(String(settings.idleSeconds));
  const secondsOk = /^\d+$/.test(seconds) && Number(seconds) >= IDLE_SECONDS_MIN && Number(seconds) <= IDLE_SECONDS_MAX;
  const secondsRange = say(`Whole number from ${IDLE_SECONDS_MIN} to ${IDLE_SECONDS_MAX}`, `رقم صحيح من ${IDLE_SECONDS_MIN} إلى ${IDLE_SECONDS_MAX}`);
  const placed = new Map(published.points.filter(point => point.screenId).map(point => [point.screenId!, point]));
  const rows = [...new Set([...placed.keys(), ...screens.map(screen => screen.id)])].sort();
  const minutes = (ms: number) => Math.max(0, Math.round(ms / 60_000));
  const changed = NAMES.filter(([key]) => stableText(settings[key]) !== stableText(published.settings[key])).map(([, en, ar]) => say(en, ar));
  if (stableText({ ...draft, settings: null }) !== stableText({ ...published, settings: null })) changed.push(say('shops, points, offers or ads', 'المحلات أو النقاط أو العروض أو الإعلانات'));
  const send = (action: () => Promise<boolean>) => { if (!hold?.()) void action(); };
  const languageNames = { en: 'English', ar: 'العربية' };
  const statusParts = status.split(' / ');

  return <div className="studio two-steps" dir={getDirection(language)} data-testid="venue-settings">
    <Step number={1} title={say('Change what you need', 'غيّر ما تريد')}>
      <div className="st-main">
        <section><h4>{say('For visitors', 'للزوار')}</h4>
          <Row title={say('Public address of the map', 'عنوان الخريطة على الإنترنت')} {...row('address')} error={problem('publicBaseUrl') ?? (atRisk > 0 && open !== 'address' ? say('Publishing this stops printed codes.', 'نشر هذا يوقف الأكواد المطبوعة.') : undefined)}
            value={settings.publicBaseUrl ? <bdi dir="ltr">{settings.publicBaseUrl}</bdi> : say('Empty: QR codes are hidden', 'فارغ: أكواد QR مخفية')}>
            <input type="url" dir="ltr" aria-label={say('Public address of the map', 'عنوان الخريطة على الإنترنت')} value={settings.publicBaseUrl ?? ''} placeholder="https://maps.example.com" data-testid="venue-public-url" onChange={event => set('publicBaseUrl', event.target.value.trim().replace(/\/+$/, '') || null)} />
            <p className="st-help">{say('Printed inside QR codes, for example https://maps.example.com. Use a domain name, never an IP address: printed codes stop working when the address changes.', 'يُطبع داخل أكواد QR، مثل https://maps.example.com. استخدم اسم نطاق وليس عنوان IP، لأن الأكواد المطبوعة تتوقف إذا تغيّر العنوان.')}</p>
            {!settings.publicBaseUrl && <p className="st-warn">{say('While this is empty, QR codes are hidden.', 'أكواد QR مخفية ما دام هذا الحقل فارغًا.')}</p>}
            {atRisk > 0 && <p className="st-warn" role="alert" data-testid="venue-codes-at-risk">{say(`Publishing this change stops every code already printed (${atRisk} point(s) have one). They would have to be printed again.`, `نشر هذا التغيير يوقف كل الأكواد المطبوعة (${atRisk} نقطة عليها كود)، ويلزم طباعتها من جديد.`)}</p>}
          </Row>
          <Row title={say('Name of the offers button', 'اسم زر العروض')} {...row('offers')} error={problem('offersLabel')} value={<><bdi>{settings.offersLabel.en}</bdi>{say(', ', '، ')}<bdi>{settings.offersLabel.ar}</bdi></>}>
            <Pair en="Name" ar="الاسم" maxLength={30} testid="venue-offers" value={settings.offersLabel} onChange={(which, value) => set('offersLabel', { ...settings.offersLabel, [which]: value })} />
          </Row>
        </section>
        <section><h4>{say('Screens', 'الشاشات')}</h4>
          <Row title={say('When nobody touches the screen', 'عندما لا يلمس أحد الشاشة')} {...row('idle')} error={secondsOk ? problem('idleSeconds') : secondsRange}
            value={say(`Starts again after ${settings.idleSeconds} seconds, ${languageNames[settings.defaultLanguage]}`, `تبدأ من جديد بعد ${settings.idleSeconds} ثانية، ${languageNames[settings.defaultLanguage]}`)}>
            <div className="st-two">
              <label className="st-field"><b>{say('Start again after (seconds)', 'تبدأ من جديد بعد (ثانية)')}</b><input type="number" inputMode="numeric" min={IDLE_SECONDS_MIN} max={IDLE_SECONDS_MAX} step={1} value={seconds} aria-invalid={!secondsOk} data-testid="venue-idle-seconds"
                onChange={event => { const text = event.target.value; setSeconds(text); if (/^\d+$/.test(text) && Number(text) >= IDLE_SECONDS_MIN && Number(text) <= IDLE_SECONDS_MAX) set('idleSeconds', Number(text)); }} onBlur={() => { if (!secondsOk) setSeconds(String(settings.idleSeconds)); }} /></label>
              <label className="st-field"><b>{say('Language after that', 'اللغة بعد ذلك')}</b><select value={settings.defaultLanguage} data-testid="venue-language" onChange={event => set('defaultLanguage', event.target.value as VenueSettings['defaultLanguage'])}><option value="en">English</option><option value="ar">العربية</option></select></label>
            </div>
            <p className="st-help">{say('Counted from the last touch, or from when the route reaches the destination.', 'تُحسب من آخر لمسة، أو من وصول المسار إلى الوجهة.')}</p>
          </Row>
          <Row title={say('Screens on the map', 'الشاشات على الخريطة')} {...row('screens')} value={rows.length ? say(`${rows.filter(id => placed.has(id)).length} of ${rows.length} have a place`, `${rows.filter(id => placed.has(id)).length} من ${rows.length} لها مكان`) : say('None has reported yet', 'لم تتصل أي شاشة بعد')}>
            {rows.length ? <ul className="st-names venue-screen-list" data-testid="venue-screens">{rows.map(id => {
              const seen = screens.find(screen => screen.id === id)?.lastSeen; const quiet = seen === undefined ? now - listeningSince > QUIET_MS : now - seen > QUIET_MS;
              const point = placed.get(id);
              return <li key={id} data-quiet={quiet || undefined}><b dir="ltr">{id}</b> <span>{point ? point.name[language] : say('No point on the map yet', 'ليس لها نقطة على الخريطة بعد')}</span>
                <span className={quiet ? 'st-warn' : 'st-help'}>{seen === undefined ? say(`Not seen since the server started ${minutes(now - listeningSince)} min ago`, `لم تظهر منذ تشغيل الخادم قبل ${minutes(now - listeningSince)} دقيقة`) : quiet ? say(`Not seen for ${minutes(now - seen)} minutes`, `لم تظهر منذ ${minutes(now - seen)} دقيقة`) : say(`Seen ${minutes(now - seen)} min ago`, `ظهرت قبل ${minutes(now - seen)} دقيقة`)}</span></li>;
            })}</ul> : <p className="st-help">{say('A screen is a page opened with ?screen= and a short name, for example /?screen=entrance.', 'الشاشة هي صفحة تُفتح بإضافة ?screen= واسم قصير، مثل ‎/?screen=entrance.')}</p>}
          </Row>
          <Row title={say('Time zone', 'المنطقة الزمنية')} {...row('zone')} error={problem('timeZone')} value={<bdi dir="ltr">{settings.timeZone}</bdi>}>
            <input dir="ltr" aria-label={say('Time zone', 'المنطقة الزمنية')} value={settings.timeZone} data-testid="venue-time-zone" onChange={event => set('timeZone', event.target.value)} />
            <p className="st-help">{say("Decides when an offer's day starts and ends, and the hours in reports.", 'تحدد بداية يوم العرض ونهايته وساعات التقارير.')}</p>
          </Row>
        </section>
        <section><h4>{say('Ads', 'الإعلانات')}</h4>
          <Switch testid="venue-ads" label={say('Show ads on idle screens', 'عرض الإعلانات على الشاشات غير المستخدمة')} checked={settings.adsEnabled} onChange={on => set('adsEnabled', on)} />
          <Switch testid="venue-ads-phones" label={say('Show a small ad on phones', 'عرض إعلان صغير على الهواتف')} checked={settings.adsOnPhones} onChange={on => set('adsOnPhones', on)} />
        </section>
        {passwordIsShort && <section><h4>{say('Safety', 'الأمان')}</h4>
          <p className="st-warn venue-password">{say('The admin password is short. Use at least 12 characters: change WAYFINDING_ADMIN_PASSWORD on the server and restart it. A server on the internet refuses a shorter one.', 'كلمة مرور الإدارة قصيرة. استخدم 12 حرفًا على الأقل: غيّر WAYFINDING_ADMIN_PASSWORD على الخادم وأعد تشغيله. الخادم المتاح على الإنترنت يرفض كلمة أقصر.')}</p>
        </section>}
      </div>
    </Step>
    <Step number={2} title={say('Check and publish', 'راجع وانشر')}>
      <p className="st-help">{say('Shops, points, offers, ads and these settings are saved and published together.', 'تُحفظ المحلات والنقاط والعروض والإعلانات وهذه الإعدادات وتُنشر معًا.')}</p>
      <Finish say={say} testid="venue" changed={changed} unsaved={unsaved} unpublished={unpublished} busy={busy} onPublish={() => send(publish)} onSave={() => send(save)}>
        {unsaved ? <p className="st-help" data-testid="venue-unsaved">{say('Not saved yet.', 'لم يُحفظ بعد.')}</p> : unpublished && <p className="st-help" data-testid="venue-unpublished">{say('Saved, not published yet.', 'محفوظ ولم يُنشر بعد.')}</p>}
        {error && <p className="st-error" role="alert" dir="auto">{error}</p>}
      </Finish>
      <p className="st-status" role="status" aria-live="polite" data-testid="venue-status">{statusParts[language === 'ar' ? statusParts.length - 1 : 0]}</p>
    </Step>
  </div>;
}

export const venueSettingsTab: VenueTab = { id: 'venue', label: { en: 'Venue settings', ar: 'إعدادات المكان' }, ready: true, steps: true, ownActions: true, sections: ['settings'], Panel };
