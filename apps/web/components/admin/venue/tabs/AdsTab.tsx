'use client';
// Owns: the "Ads" page of the CMS (T411) in two steps: arrange the ads (add, order by dragging or arrow keys, seconds, name, play or stop, delete, a video's picture for phones,
// where ads show), then look at them and publish. Draft, saving and publishing come from useVenueCms(); rules of the data are in lib/venue/ads.ts; pure list edits in ads-model.ts.
import { useEffect, useState } from 'react';
import { GripVertical } from 'lucide-react';
import type { Language } from '@wayfinding/map-engine';
import { LIMITS, newId, stableText, type VenueAd } from '../../../../lib/venue';
import { AD_SECONDS_MAX, AD_SECONDS_MIN } from '../../../../lib/venue/ads';
import { useSay, type Say } from '../../studio/language';
import { FilePick, Group, Row, Step, Switch } from '../../studio/Steps';
import { useReorder } from '../../useReorder';
import type { VenueTab } from '../venue-tab';
import { uploadMedia, videoSeconds } from '../upload-media';
import { CancelUpload, useCancel } from '../CancelUpload';
import { useVenueCms } from '../venue-cms';
import { oneOf, VenueFinish } from '../VenueFinish';
import { IMAGE_SECONDS, nameFromFile, placeAd, roundSeconds, secondsForVideo } from './ads-model';
import './ads-tab.css';

const IMAGES = 'image/jpeg,image/png,image/webp,image/avif';
function changes(ads: readonly VenueAd[], before: readonly VenueAd[], say: Say): string[] {
  const old = new Map(before.map(ad => [ad.id, ad])); const now = new Set(ads.map(ad => ad.id));
  const list = ads.flatMap(ad => !old.has(ad.id) ? [say(`${ad.name}: a new ad`, `${ad.name}: إعلان جديد`)] : stableText(ad) !== stableText(old.get(ad.id)) ? [ad.name] : []);
  list.push(...before.filter(ad => !now.has(ad.id)).map(ad => say(`${ad.name}: deleted`, `${ad.name}: حُذف`)));
  if (stableText(ads.map(ad => ad.id).filter(id => old.has(id))) !== stableText(before.map(ad => ad.id).filter(id => now.has(id)))) list.push(say('the order of the ads', 'ترتيب الإعلانات'));
  return list.length > 4 ? [...list.slice(0, 4), say(`and ${list.length - 4} more`, `و${list.length - 4} غيرها`)] : list;
}

function Panel({ hold, shown = true, target }: { hold?: () => boolean; shown?: boolean; target?: { id: string } }) {
  const { draft, published, edit, problems } = useVenueCms(); const { ads, settings } = draft;
  const { language, say } = useSay();
  const [busy, setBusy] = useState(''); const [status, setStatus] = useState(''); const [error, setError] = useState('');
  const [chosen, setChosen] = useState(''); const [where, setWhere] = useState(false); const [playing, setPlaying] = useState<number | null>(null);
  const change = (id: string, patch: Partial<VenueAd>) => edit('ads', current => current.map(ad => ad.id === id ? { ...ad, ...patch } : ad));
  const cancel = useCancel();
  useEffect(() => { if (target) setChosen(target.id); }, [target]);
  async function run(target: string, work: () => Promise<void>) {
    setBusy(target); setError('');
    try { await work(); } catch (reason) {
      if (reason instanceof DOMException && reason.name === 'AbortError') setStatus(say('Cancelled', 'أُلغي'));
      else { setStatus(say('Upload failed', 'فشل الرفع')); setError(reason instanceof Error ? reason.message : String(reason)); }
    } finally { cancel.end(); setBusy(''); }
  }
  const add = (file: File) => run('new', async () => {
    const kind = file.type.startsWith('video/') ? 'video' : 'image';
    const stored = await uploadMedia(file, kind === 'video' ? 'video' : 'ad', setStatus, kind === 'video' ? { signal: cancel.start() } : {});
    const durationSeconds = kind === 'video' ? secondsForVideo(await videoSeconds(stored.file)) : IMAGE_SECONDS;
    let id = '';
    edit('ads', current => { id = newId(current.map(ad => ad.id)); return [...current, { id, name: nameFromFile(file.name), kind, url: stored.url, ...(stored.sources ? { sources: stored.sources } : {}), poster: null, durationSeconds, active: true }]; });
    if (id) setChosen(id);
  });
  const addPoster = (id: string, file: File) => run(id, async () => { const stored = await uploadMedia(file, 'poster', setStatus); change(id, { poster: stored.url }); });

  const on = ads.filter(ad => ad.active); const off = ads.filter(ad => !ad.active);
  const move = (id: string, overId: string) => edit('ads', current => placeAd(current, id, overId));
  const words = (list: readonly VenueAd[]) => ({ rtl: language === 'ar', say: (id: string, position: number, total: number) => { const name = list.find(ad => ad.id === id)?.name ?? ''; return say(`${name} moved to position ${position} of ${total}.`, `انتقل ${name} إلى الموضع ${position} من ${total}.`); } });
  const onOrder = useReorder(on.map(ad => ad.id), move, words(on));
  const offOrder = useReorder(off.map(ad => ad.id), move, words(off));
  const round = roundSeconds(ads); const full = ads.length >= LIMITS.ads;

  // "Play all": the ads that are on, one after another for their seconds, once.
  const now = playing === null ? undefined : on[playing];
  useEffect(() => {
    if (!now) { setPlaying(null); return; }
    const timer = setTimeout(() => setPlaying(index => index === null || index + 1 >= on.length ? null : index + 1), now.durationSeconds * 1000);
    return () => clearTimeout(timer);
  }, [now?.id, now?.durationSeconds, on.length]);
  useEffect(() => { if (!shown) setPlaying(null); }, [shown]);
  const seen = now ?? ads.find(ad => ad.id === chosen) ?? on[0];

  const rows = (list: readonly VenueAd[], order: ReturnType<typeof useReorder>, title: string, testid: string) => list.length > 0 && <div data-testid={testid}><Group title={title}>{list.map(ad => {
    const sort = order.item(ad.id);
    return <li key={ad.id} ref={sort.ref} data-dragging={sort['data-dragging']} data-chosen={chosen === ad.id || undefined} data-testid={`ad-${ad.id}`} className="ads-item">
      <button type="button" className="ads-handle" {...order.handle(ad.id)} data-testid={`ad-handle-${ad.id}`} aria-label={say(`Move ${ad.name}: drag or use the arrow keys`, `حرّك ${ad.name}: اسحب أو استخدم الأسهم`)}><GripVertical aria-hidden="true" /></button>
      <AdEntry ad={ad} open={chosen === ad.id} language={language} busy={busy} problem={field => problems.find(item => item.section === 'ads' && item.id === ad.id && item.field === field)?.message}
        onPress={() => { setChosen(chosen === ad.id ? '' : ad.id); setPlaying(null); }} onChange={patch => change(ad.id, patch)} onPoster={file => void addPoster(ad.id, file)}
        onRemove={() => { edit('ads', current => current.filter(item => item.id !== ad.id)); setChosen(''); }} />
    </li>;
  })}</Group></div>;

  return <div className="studio ads" data-testid="ads-tab" data-page="ads" dir={language === 'ar' ? 'rtl' : 'ltr'} lang={language}>
    <Step number={1} title={say('Arrange the ads', 'رتّب الإعلانات')}>
      <p className="st-help">{say(`Ads fill a screen after ${settings.idleSeconds} seconds without a touch and play in this order, again and again. Any touch opens the map. Videos play without sound.`, `تملأ الإعلانات الشاشة بعد ${settings.idleSeconds} ثانية دون لمس وتُعرض بهذا الترتيب باستمرار. أي لمسة تفتح الخريطة. تُعرض الفيديوهات بلا صوت.`)}</p>
      <div data-testid="ads-list">
        {rows(on, onOrder, say('Playing', 'تُعرض'), 'ads-playing')}
        {rows(off, offOrder, say('Not playing', 'لا تُعرض'), 'ads-stopped')}
      </div>
      {!ads.length && <p className="st-help">{say('No ads yet. An idle screen goes back to the clean map.', 'لا توجد إعلانات بعد. تعود الشاشة غير المستخدمة إلى الخريطة.')}</p>}
      <p className="sr-only" role="status" aria-live="polite" data-testid="ads-moved">{onOrder.announcement || offOrder.announcement}</p>
      <div className="ads-upload">
        {!full ? <FilePick label={say('Add a picture or video', 'إضافة صورة أو فيديو')} accept={`${IMAGES},video/mp4,video/webm`} disabled={!!busy} testid="ads-add" onFiles={files => void add(files[0])} />
          : <p className="st-warn">{say(`At most ${LIMITS.ads} ads`, `${LIMITS.ads} إعلانًا كحد أقصى`)}</p>}
        <p className="st-status" role="status" aria-live="polite">{oneOf(status, language)}</p>
        <CancelUpload cancel={cancel} />
        {error && <p className="st-error" role="alert">{error}</p>}
        <p className="st-help">{say('Best size: the same shape as the screen, 1920 × 1080 or 1080 × 1920. Another shape shows whole, with black bars. Videos keep their picture up to 1920 × 1080.', 'أفضل مقاس: نفس شكل الشاشة، 1920 × 1080 أو 1080 × 1920. أي شكل آخر يظهر كاملًا مع حواف سوداء. تحتفظ الفيديوهات بصورتها حتى 1920 × 1080.')}</p>
      </div>
      <Row title={say('Where ads show', 'أين تظهر الإعلانات')} value={settings.adsEnabled ? settings.adsOnPhones ? say('Idle screens and phones', 'الشاشات والهواتف') : say('Idle screens only', 'الشاشات فقط') : settings.adsOnPhones ? say('Phones only', 'الهواتف فقط') : say('Nowhere', 'لا مكان')} open={where} onToggle={() => setWhere(!where)} testid="ads-where">
        <Switch label={say('Show ads on idle screens', 'عرض الإعلانات على الشاشات غير المستخدمة')} testid="ads-enabled" checked={settings.adsEnabled} onChange={adsEnabled => edit('settings', current => ({ ...current, adsEnabled }))} />
        <Switch label={say('Show a small ad on phones', 'عرض إعلان صغير على الهواتف')} testid="ads-phones" checked={settings.adsOnPhones} onChange={adsOnPhones => edit('settings', current => ({ ...current, adsOnPhones }))} />
      </Row>
    </Step>
    <Step number={2} title={say('Check and publish', 'راجع وانشر')}>
      {seen && shown && <div className="ads-screen" data-testid="ads-preview" data-ad={seen.id}>{seen.kind === 'video'
        ? <video key={`${seen.id}${now ? ' play' : ''}`} src={seen.url} poster={seen.poster ?? undefined} muted controls playsInline autoPlay={!!now} preload="metadata" aria-label={seen.name} />
        : <img src={seen.url} alt={seen.name} />}</div>}
      {on.length > 0 && <button type="button" className="st-btn" aria-pressed={!!now} data-testid="ads-play" onClick={() => setPlaying(now ? null : 0)}>{now ? say('Stop', 'إيقاف') : say('Play all', 'تشغيل الكل')}</button>}
      {ads.length > 0 && <p className="st-help" data-testid="ads-round">{round ? say(`One round takes ${round} seconds.`, `تستغرق الدورة الواحدة ${round} ثانية.`) : say('No ad is on, so an idle screen shows the map.', 'لا يوجد إعلان مفعّل، لذا تعرض الشاشة الخريطة.')}</p>}
      <VenueFinish own={['ads', 'settings']} changed={[...changes(ads, published.ads, say), ...(stableText(settings) !== stableText(published.settings) ? [say('the settings', 'الإعدادات')] : [])]} hold={hold} />
    </Step>
  </div>;
}

function AdEntry({ ad, open, language, busy, problem, onPress, onChange, onRemove, onPoster }: { ad: VenueAd; open: boolean; language: Language; busy: string; problem: (field: string) => string | undefined; onPress: () => void; onChange: (patch: Partial<VenueAd>) => void; onRemove: () => void; onPoster: (file: File) => void }) {
  const { say } = useSay();
  // Kept as typed, so a number being retyped is not forced to a valid one after each key.
  const [seconds, setSeconds] = useState(String(ad.durationSeconds)); const [removing, setRemoving] = useState(false);
  const valid = (text: string) => /^\d+$/.test(text) && Number(text) >= AD_SECONDS_MIN && Number(text) <= AD_SECONDS_MAX; const secondsOk = valid(seconds);
  const errors = [secondsOk ? problem('durationSeconds') : say(`Whole number from ${AD_SECONDS_MIN} to ${AD_SECONDS_MAX}`, `رقم صحيح من ${AD_SECONDS_MIN} إلى ${AD_SECONDS_MAX}`), problem('name'), problem('url'), problem('poster')].filter((text): text is string => !!text);
  const kind = ad.kind === 'video' ? say('Video', 'فيديو') : say('Picture', 'صورة');
  return <div className="ads-entry">
    <button type="button" className="st-item" aria-expanded={open} data-testid={`ad-row-${ad.id}`} onClick={onPress}>
      {ad.kind === 'video' && !ad.poster ? <video className="ads-thumb" src={ad.url} muted preload="metadata" /> : <img className="ads-thumb" src={ad.kind === 'video' ? ad.poster! : ad.url} alt="" draggable={false} />}
      <span className="st-text"><b dir="auto">{ad.name || say('No name', 'بلا اسم')}</b><small>{kind}{say(', ', '، ')}{say(`${ad.durationSeconds} seconds`, `${ad.durationSeconds} ثانية`)}</small>
        {ad.kind === 'video' && !ad.poster && <small>{say('Phones skip it until it has a picture.', 'لا يظهر على الهواتف حتى تضيف له صورة.')}</small>}</span>
    </button>
    {errors.map(text => <p key={text} className="st-error" role="alert">{text}</p>)}
    {open && <div className="ads-controls">
      <label className="st-field">{say('Name (for staff)', 'الاسم (للموظفين)')}<input maxLength={LIMITS.name} value={ad.name} data-testid="ad-name" onChange={event => onChange({ name: event.target.value })} /></label>
      <label className="st-field ads-seconds">{say('Shows for (seconds)', 'مدة العرض (ثانية)')}<input type="number" inputMode="numeric" min={AD_SECONDS_MIN} max={AD_SECONDS_MAX} step={1} value={seconds} aria-invalid={!secondsOk} data-testid="ad-seconds"
        onChange={event => { const text = event.target.value; setSeconds(text); if (valid(text)) onChange({ durationSeconds: Number(text) }); }} onBlur={() => { if (!secondsOk) setSeconds(String(ad.durationSeconds)); }} /></label>
      <div className="st-actions">
        {ad.kind === 'video' && <FilePick label={ad.poster ? say('Change the picture for phones', 'تغيير صورة الهواتف') : say('Add a picture for phones', 'إضافة صورة للهواتف')} accept={IMAGES} disabled={!!busy} testid="ad-poster" onFiles={files => onPoster(files[0])} />}
        <button type="button" className="st-btn" data-testid="ad-toggle" onClick={() => onChange({ active: !ad.active })}>{ad.active ? say('Stop playing', 'أوقف العرض') : say('Play it', 'اعرضه')}</button>
        {removing ? <><button type="button" className="st-btn" data-danger="" data-testid="ad-delete-confirm" onClick={onRemove}>{say('Delete this ad', 'حذف الإعلان')}</button><button type="button" className="st-btn" autoFocus onClick={() => setRemoving(false)}>{say('Keep it', 'الإبقاء عليه')}</button></>
          : <button type="button" className="st-btn" data-testid="ad-delete" onClick={() => setRemoving(true)}>{say('Delete', 'حذف')}</button>}
      </div>
      {busy === ad.id && <p className="st-status" lang={language}>{say('Uploading…', 'جارٍ الرفع…')}</p>}
    </div>}
  </div>;
}

export const adsTab: VenueTab = { id: 'ads', label: { en: 'Ads', ar: 'الإعلانات' }, ready: true, sections: ['ads'], steps: true, ownActions: true, Panel };
