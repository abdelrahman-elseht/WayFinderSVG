'use client';
// Owns: the CMS panel with the building-level kiosk settings (direction captions, voice, Braille and sign-language switches, low reach strip height, low reach stepping rooms via LowReachRoomsEditor): local draft state,
// save draft / publish through /api/admin/settings, bilingual (English / Arabic) labels, keyboard-operable switches.
// Does not own: the settings store (lib/kiosk-settings-store.ts) or how the kiosk uses the values (WayfindingApp.tsx).
import { useEffect, useState } from 'react';
import { LOW_REACH_STRIP_MAX, LOW_REACH_STRIP_MIN } from '../../lib/kiosk-settings-limits';
import type { KioskSettings, SettingsStoreState } from '../../lib/kiosk-settings-store';
import type { CurationFloor, SteppingCuration } from '../../lib/low-reach-curation';
import type { CurationRoomInfo } from '../../lib/low-reach-room-ids';
import LowReachRoomsEditor from './LowReachRoomsEditor';
import './kiosk-settings.css';

const switches: { key: 'captionsEnabled' | 'voiceEnabled' | 'brailleEnabled' | 'signsEnabled'; id: string; en: string; ar: string; helpEn: string; helpAr: string }[] = [
  { key: 'captionsEnabled', id: 'setting-captions', en: 'Direction captions', ar: 'ترجمة الاتجاهات النصية',
    helpEn: 'Shows the current and next step above the route bar, synced with the arrow.', helpAr: 'تعرض الخطوة الحالية والتالية فوق شريط المسار بالتزامن مع السهم.' },
  { key: 'voiceEnabled', id: 'setting-voice', en: 'Direction voice', ar: 'إرشاد الاتجاهات الصوتي',
    helpEn: 'Speaks each step as the arrow nears it, and shows the mute button to visitors.', helpAr: 'ينطق كل خطوة عند اقتراب السهم منها، ويعرض زر الكتم للزوار.' },
  { key: 'brailleEnabled', id: 'setting-braille', en: 'Braille option', ar: 'خيار برايل',
    helpEn: 'Shows the "Show Braille" switch in the visitor accessibility panel. Off hides it and turns it off for every visitor.', helpAr: 'يعرض مفتاح "عرض برايل" في لوحة إمكانية الوصول للزوار. الإيقاف يخفيه ويطفئه لكل الزوار.' },
  { key: 'signsEnabled', id: 'setting-signs', en: 'Sign language option', ar: 'خيار لغة الإشارة',
    helpEn: 'Shows the "Sign language" switch in the visitor accessibility panel. Off hides it and turns it off for every visitor.', helpAr: 'يعرض مفتاح "لغة الإشارة" في لوحة إمكانية الوصول للزوار. الإيقاف يخفيه ويطفئه لكل الزوار.' },
];

export default function KioskSettingsPanel({ initial, revision: initialRevision, curationRooms, onUnsavedChange, saveRef }: { initial: SettingsStoreState; revision: string; curationRooms: Record<CurationFloor, CurationRoomInfo[]>; onUnsavedChange?: (unsaved: boolean) => void; /** The studio's "Save draft" before leaving: resolves to the reason it failed, or null. */ saveRef?: { current: (() => Promise<string | null>) | null } }) {
  const [draft, setDraft] = useState<KioskSettings>(initial.draft);
  const [published, setPublished] = useState<KioskSettings>(initial.published);
  const [savedDraft, setSavedDraft] = useState<KioskSettings>(initial.draft);
  const [revision, setRevision] = useState(initialRevision);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('Loaded. Visitors see the published values.');
  const [error, setError] = useState('');
  const dirty = switches.some(item => draft[item.key] !== published[item.key]) || draft.lowReachStripHeight !== published.lowReachStripHeight || JSON.stringify(draft.lowReachStepping) !== JSON.stringify(published.lowReachStepping);
  // "Unsaved" = edits the server does not hold yet (draft differs from the last saved or published draft); `dirty` above is draft vs published.
  const unsaved = JSON.stringify(draft) !== JSON.stringify(savedDraft);
  useEffect(() => { onUnsavedChange?.(unsaved); }, [unsaved, onUnsavedChange]);
  const heightValid = Number.isInteger(draft.lowReachStripHeight) && draft.lowReachStripHeight >= LOW_REACH_STRIP_MIN && draft.lowReachStripHeight <= LOW_REACH_STRIP_MAX;

  async function submit(action: 'save' | 'publish'): Promise<string | null> {
    const sent = draft;
    setBusy(true); setError('');
    setStatus(action === 'publish' ? 'Publishing…' : 'Saving draft…');
    try {
      const response = await fetch('/api/admin/settings', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CMS-Editor': '1' },
        body: JSON.stringify({ action, settings: draft, revision }),
      });
      const result = await response.json();
      if (!response.ok || result.error) throw new Error(result.error || `Request failed (${response.status})`);
      setRevision(result.revision); setPublished(result.published); setSavedDraft(sent);
      if (action === 'publish' && typeof BroadcastChannel !== 'undefined') { const channel = new BroadcastChannel('wayfinding-navigation-publication'); channel.postMessage({ settings: true }); channel.close(); }
      setStatus(action === 'publish' ? 'Published. Open kiosks pick this up on their next load.' : 'Draft saved; the kiosk is unchanged.');
      return null;
    } catch (reason) {
      setStatus('Save failed. Nothing was applied.');
      const message = reason instanceof Error ? reason.message : String(reason);
      setError(message);
      return message;
    } finally { setBusy(false); }
  }
  useEffect(() => { if (saveRef) saveRef.current = () => submit('save'); });

  return <section className="kiosk-settings" aria-labelledby="kiosk-settings-title" data-testid="kiosk-settings">
    <p className="kiosk-settings-scope" data-testid="kiosk-settings-scope">Kiosk settings apply to all floors and are published separately from room content. <span lang="ar" dir="rtl">تنطبق إعدادات الكشك على كل الطوابق وتُنشر بشكل منفصل عن محتوى الغرف.</span></p>
    <h2 id="kiosk-settings-title">Kiosk directions <span lang="ar" dir="rtl">إرشادات الكشك</span></h2>
    <ul>{switches.map(item => <li key={item.key}>
      <label htmlFor={item.id}>
        <input id={item.id} type="checkbox" role="switch" checked={draft[item.key]} aria-checked={draft[item.key]} data-testid={item.id}
          onChange={event => setDraft(current => ({ ...current, [item.key]: event.target.checked }))} />
        <span><strong>{item.en} <span lang="ar" dir="rtl">{item.ar}</span></strong>
          <small>{item.helpEn}</small><small lang="ar" dir="rtl">{item.helpAr}</small>
          <small>Published: {published[item.key] ? 'on / مفعل' : 'off / متوقف'}</small></span>
      </label>
    </li>)}
      <li className="kiosk-settings-number">
        <label htmlFor="setting-low-reach-height"><span><strong>Low reach strip height <span lang="ar" dir="rtl">ارتفاع شريط الوصول المنخفض</span></strong>
          <small>Share of the screen height used by the bottom control strip in Low reach mode ({LOW_REACH_STRIP_MIN} to {LOW_REACH_STRIP_MAX} percent).</small>
          <small lang="ar" dir="rtl">نسبة ارتفاع الشاشة التي يشغلها شريط التحكم السفلي في وضع الوصول المنخفض (من {LOW_REACH_STRIP_MIN} إلى {LOW_REACH_STRIP_MAX} بالمئة).</small>
          <small>Published: {published.lowReachStripHeight}% / <span lang="ar" dir="rtl">منشور</span></small></span></label>
        <input id="setting-low-reach-height" type="number" inputMode="numeric" min={LOW_REACH_STRIP_MIN} max={LOW_REACH_STRIP_MAX} step={1} value={Number.isNaN(draft.lowReachStripHeight) ? '' : draft.lowReachStripHeight} aria-invalid={!heightValid} data-testid="setting-low-reach-height"
          onChange={event => setDraft(current => ({ ...current, lowReachStripHeight: event.target.value === '' ? Number.NaN : Number(event.target.value) }))} />
        <span aria-hidden="true">%</span>
      </li></ul>
    <LowReachRoomsEditor value={draft.lowReachStepping} rooms={curationRooms} onChange={(next: SteppingCuration) => setDraft(current => ({ ...current, lowReachStepping: next }))} />
    <div className="kiosk-settings-actions">
      <button type="button" disabled={busy || (!dirty && !unsaved) || !heightValid} onClick={() => submit('save')} data-testid="settings-save">Save kiosk settings <span lang="ar" dir="rtl">حفظ إعدادات الكشك</span></button>
      <button type="button" disabled={busy || !heightValid} onClick={() => submit('publish')} data-testid="settings-publish">Publish kiosk settings <span lang="ar" dir="rtl">نشر إعدادات الكشك</span></button>
      {unsaved && <span className="kiosk-settings-unsaved" data-testid="kiosk-unsaved"><i aria-hidden="true" /> Unsaved changes <span lang="ar" dir="rtl">تغييرات غير محفوظة</span></span>}
    </div>
    <p role="status" aria-live="polite" data-testid="settings-status">{status}</p>
    {error && <p role="alert" className="kiosk-settings-error">{error}</p>}
  </section>;
}
