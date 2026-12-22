'use client';
// Owns: the "Ads" tab of the CMS (T411): upload a picture or a video, preview, name, seconds, order, on/off, the picture phones show for a video, and the two ad switches.
// Draft, saving and publishing come from useVenueCms() (../venue-cms.tsx); rules of the data are in lib/venue/ads.ts; pure list edits in ads-model.ts.
import { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { LIMITS, newId, type VenueAd } from '../../../../lib/venue';
import { AD_SECONDS_MAX, AD_SECONDS_MIN } from '../../../../lib/venue/ads';
import { Bi, BiNote, UploadField } from '../../CmsFields';
import type { VenueTab } from '../venue-tab';
import { uploadMedia, videoSeconds } from '../upload-media';
import { CancelUpload, useCancel } from '../CancelUpload';
import { useVenueCms } from '../venue-cms';
import { IMAGE_SECONDS, moveAd, nameFromFile, roundSeconds, secondsForVideo } from './ads-model';
import './ads-tab.css';

const IMAGES = 'image/jpeg,image/png,image/webp,image/avif';

function Panel() {
  const { draft, edit, problems } = useVenueCms(); const { ads, settings } = draft;
  const [busy, setBusy] = useState(''); const [status, setStatus] = useState(''); const [error, setError] = useState('');
  const list = useRef<HTMLOListElement>(null);
  const change = (id: string, patch: Partial<VenueAd>) => edit('ads', current => current.map(ad => ad.id === id ? { ...ad, ...patch } : ad));

  const cancel = useCancel();
  async function run(target: string, work: () => Promise<void>) {
    setBusy(target); setError('');
    try { await work(); } catch (reason) {
      if (reason instanceof DOMException && reason.name === 'AbortError') setStatus('Cancelled / أُلغي');
      else { setStatus('Upload failed / فشل الرفع'); setError(reason instanceof Error ? reason.message : String(reason)); }
    } finally { cancel.end(); setBusy(''); }
  }
  const add = (file: File) => run('new', async () => {
    const kind = file.type.startsWith('video/') ? 'video' : 'image';
    const stored = await uploadMedia(file, kind === 'video' ? 'video' : 'ad', setStatus, kind === 'video' ? { signal: cancel.start() } : {});
    const durationSeconds = kind === 'video' ? secondsForVideo(await videoSeconds(stored.file)) : IMAGE_SECONDS;
    edit('ads', current => [...current, { id: newId(current.map(ad => ad.id)), name: nameFromFile(file.name), kind, url: stored.url, ...(stored.sources ? { sources: stored.sources } : {}), poster: null, durationSeconds, active: true }]);
  });
  const addPoster = (id: string, file: File) => run(id, async () => { const stored = await uploadMedia(file, 'poster', setStatus); change(id, { poster: stored.url }); });
  function move(id: string, by: -1 | 1) {
    edit('ads', current => moveAd(current, id, by));
    // The pressed button moved with its row; at an end it is off, so keep the keyboard on the row.
    requestAnimationFrame(() => { const row = list.current?.querySelector<HTMLElement>(`[data-ad="${id}"]`); if (row && !row.contains(document.activeElement)) row.querySelector<HTMLElement>('button:not(:disabled)')?.focus(); });
  }

  const round = roundSeconds(ads); const full = ads.length >= LIMITS.ads;
  return <div className="venue-panel" data-testid="ads-tab">
    <h2><Bi en="Ads" ar="الإعلانات" /></h2>
    <BiNote className="cms-note" en={`Ads fill a screen after ${settings.idleSeconds} seconds without a touch and play in this order, again and again. Any touch opens the map. Videos play without sound. Nothing shows to visitors before Publish.`}
      ar={`تملأ الإعلانات الشاشة بعد ${settings.idleSeconds} ثانية دون لمس وتُعرض بهذا الترتيب باستمرار. أي لمسة تفتح الخريطة. تُعرض الفيديوهات بلا صوت. لا يظهر شيء للزوار قبل النشر.`} />
    <label className="venue-switch"><input type="checkbox" role="switch" checked={settings.adsEnabled} data-testid="ads-enabled" onChange={event => edit('settings', current => ({ ...current, adsEnabled: event.target.checked }))} /><Bi en="Show ads on idle screens" ar="عرض الإعلانات على الشاشات غير المستخدمة" /></label>
    <label className="venue-switch"><input type="checkbox" role="switch" checked={settings.adsOnPhones} data-testid="ads-phones" onChange={event => edit('settings', current => ({ ...current, adsOnPhones: event.target.checked }))} /><Bi en="Show a small ad on phones" ar="عرض إعلان صغير على الهواتف" /></label>

    <div className="ads-upload"><UploadField label="Add a picture or a video / إضافة صورة أو فيديو" accept={`${IMAGES},video/mp4,video/webm`} status={status} disabled={!!busy || full} onFile={file => void add(file)} />
      <BiNote en="Best size: the same shape as the screen, 1920 × 1080 or 1080 × 1920. Another shape shows whole, with black bars. Videos keep their picture up to 1920 × 1080." ar="أفضل مقاس: نفس شكل الشاشة، 1920 × 1080 أو 1080 × 1920. أي شكل آخر يظهر كاملًا مع حواف سوداء. تحتفظ الفيديوهات بصورتها حتى 1920 × 1080." />
      <CancelUpload cancel={cancel} /></div>
    {full && <p className="venue-warn"><Bi en={`At most ${LIMITS.ads} ads`} ar={`${LIMITS.ads} إعلانًا كحد أقصى`} /></p>}
    {error && <p className="cms-field-error" role="alert">{error}</p>}

    <h3><Bi en={`Play order (${ads.length})`} ar="ترتيب العرض" /></h3>
    {ads.length > 0 && <p className="venue-help" data-testid="ads-round"><Bi en={round ? `One round takes ${round} seconds.` : 'No ad is on, so an idle screen shows the map.'} ar={round ? `تستغرق الدورة الواحدة ${round} ثانية.` : 'لا يوجد إعلان مفعّل، لذا تعرض الشاشة الخريطة.'} /></p>}
    {ads.length ? <ol className="ads-list" ref={list} data-testid="ads-list">{ads.map((ad, index) => <AdRow key={ad.id} ad={ad} index={index} last={index === ads.length - 1} busy={busy} problem={field => problems.find(item => item.section === 'ads' && item.id === ad.id && item.field === field)?.message}
      onChange={patch => change(ad.id, patch)} onMove={by => move(ad.id, by)} onRemove={() => edit('ads', current => current.filter(item => item.id !== ad.id))} onPoster={file => void addPoster(ad.id, file)} />)}</ol>
      : <BiNote en="No ads yet. An idle screen goes back to the clean map." ar="لا توجد إعلانات بعد. تعود الشاشة غير المستخدمة إلى الخريطة." />}
  </div>;
}

function AdRow({ ad, index, last, busy, problem, onChange, onMove, onRemove, onPoster }: { ad: VenueAd; index: number; last: boolean; busy: string; problem: (field: string) => string | undefined; onChange: (patch: Partial<VenueAd>) => void; onMove: (by: -1 | 1) => void; onRemove: () => void; onPoster: (file: File) => void }) {
  // Kept as typed, so a number being retyped is not forced to a valid one after each key.
  const [seconds, setSeconds] = useState(String(ad.durationSeconds)); const [removing, setRemoving] = useState(false);
  const valid = (text: string) => /^\d+$/.test(text) && Number(text) >= AD_SECONDS_MIN && Number(text) <= AD_SECONDS_MAX; const secondsOk = valid(seconds);
  const errors = [secondsOk ? problem('durationSeconds') : `Whole number from ${AD_SECONDS_MIN} to ${AD_SECONDS_MAX} / رقم صحيح من ${AD_SECONDS_MIN} إلى ${AD_SECONDS_MAX}`, problem('name'), problem('url'), problem('poster')].filter(Boolean);
  return <li data-ad={ad.id} data-off={!ad.active || undefined}>
    <div className="ads-preview">{ad.kind === 'video' ? <video src={ad.url} poster={ad.poster ?? undefined} muted controls playsInline preload="metadata" aria-label={ad.name} /> : <img src={ad.url} alt={ad.name} loading="lazy" />}</div>
    <div className="ads-fields">
      <div className="venue-field"><label htmlFor={`ad-name-${ad.id}`}><Bi en="Name (for staff)" ar="الاسم (للموظفين)" /></label><input id={`ad-name-${ad.id}`} maxLength={LIMITS.name} value={ad.name} onChange={event => onChange({ name: event.target.value })} /></div>
      <div className="venue-field"><label htmlFor={`ad-seconds-${ad.id}`}><Bi en="Shows for (seconds)" ar="مدة العرض (ثانية)" /></label><input id={`ad-seconds-${ad.id}`} type="number" inputMode="numeric" min={AD_SECONDS_MIN} max={AD_SECONDS_MAX} step={1} value={seconds} aria-invalid={!secondsOk}
        onChange={event => { const text = event.target.value; setSeconds(text); if (valid(text)) onChange({ durationSeconds: Number(text) }); }} onBlur={() => { if (!secondsOk) setSeconds(String(ad.durationSeconds)); }} /></div>
      <label className="venue-switch"><input type="checkbox" role="switch" checked={ad.active} onChange={event => onChange({ active: event.target.checked })} /><Bi en="On" ar="مفعّل" /></label>
      {ad.kind === 'video' && <UploadField label={ad.poster ? 'Change the picture for phones / تغيير صورة الهواتف' : 'Picture for phones (without it, phones skip this ad) / صورة للهواتف (بدونها لا يظهر الإعلان على الهواتف)'} accept={IMAGES} status={busy === ad.id ? 'Uploading… / جارٍ الرفع…' : ''} disabled={!!busy} onFile={onPoster} />}
      {errors.map(text => <p key={text} className="cms-field-error" role="alert">{text}</p>)}
    </div>
    <div className="ads-actions">
      <button type="button" disabled={index === 0} onClick={() => onMove(-1)} aria-label={`Move ${ad.name} up / تحريك لأعلى`}><ArrowUp size={18} aria-hidden="true" /></button>
      <button type="button" disabled={last} onClick={() => onMove(1)} aria-label={`Move ${ad.name} down / تحريك لأسفل`}><ArrowDown size={18} aria-hidden="true" /></button>
      {removing ? <><button type="button" className="ads-danger" onClick={onRemove}><Bi en="Delete" ar="حذف" /></button><button type="button" autoFocus onClick={() => setRemoving(false)}><Bi en="Keep" ar="إبقاء" /></button></>
        : <button type="button" onClick={() => setRemoving(true)} aria-label={`Delete ${ad.name} / حذف`}><Trash2 size={18} aria-hidden="true" /></button>}
    </div>
  </li>;
}

export const adsTab: VenueTab = { id: 'ads', label: { en: 'Ads', ar: 'الإعلانات' }, ready: true, sections: ['ads'], Panel };
