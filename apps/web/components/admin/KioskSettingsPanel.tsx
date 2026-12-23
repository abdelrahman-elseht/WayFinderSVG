'use client';
// Owns: the Kiosk page of the CMS, two steps: the building-level screen settings (direction captions, voice, Braille and sign-language switches, low reach strip height,
// low reach stepping rooms via LowReachRoomsEditor), then check and publish. Local draft state, save / publish through /api/admin/settings, one interface language.
// Does not own: the settings store (lib/kiosk-settings-store.ts) or how the kiosk uses the values (WayfindingApp.tsx).
import { useEffect, useState } from 'react';
import { getDirection } from '@wayfinding/i18n';
import { LOW_REACH_STRIP_MAX, LOW_REACH_STRIP_MIN } from '../../lib/kiosk-settings-limits';
import type { KioskSettings, SettingsStoreState } from '../../lib/kiosk-settings-store';
import type { CurationFloor, SteppingCuration } from '../../lib/low-reach-curation';
import type { CurationRoomInfo } from '../../lib/low-reach-room-ids';
import LowReachRoomsEditor, { steppingSummary } from './LowReachRoomsEditor';
import { Finish, Row, Step, Switch } from './studio/Steps';
import { useSay } from './studio/language';
import './kiosk-settings.css';
import './two-steps.css';

type SwitchKey = 'captionsEnabled' | 'voiceEnabled' | 'brailleEnabled' | 'signsEnabled';
type Item = { key: SwitchKey; id: string; en: string; ar: string; helpEn: string; helpAr: string };
const groups: { en: string; ar: string; items: Item[] }[] = [
  { en: 'On the way', ar: 'في الطريق', items: [
    { key: 'captionsEnabled', id: 'setting-captions', en: 'Show the steps as text', ar: 'عرض الخطوات نصًا', helpEn: 'The current and next step, above the route bar.', helpAr: 'الخطوة الحالية والتالية فوق شريط المسار.' },
    { key: 'voiceEnabled', id: 'setting-voice', en: 'Say the steps aloud', ar: 'نطق الخطوات بصوت', helpEn: 'Visitors get a mute button.', helpAr: 'يظهر للزوار زر كتم الصوت.' }] },
  { en: 'Accessibility tools', ar: 'أدوات إمكانية الوصول', items: [
    { key: 'brailleEnabled', id: 'setting-braille', en: 'Braille', ar: 'برايل', helpEn: 'Offers Braille in the accessibility panel. Off turns it off for every visitor.', helpAr: 'يتيح برايل في لوحة إمكانية الوصول. الإيقاف يطفئه لكل الزوار.' },
    { key: 'signsEnabled', id: 'setting-signs', en: 'Sign language', ar: 'لغة الإشارة', helpEn: 'Offers sign language in the accessibility panel. Off turns it off for every visitor.', helpAr: 'يتيح لغة الإشارة في لوحة إمكانية الوصول. الإيقاف يطفئها لكل الزوار.' }] },
];
type Text = { en: string; ar: string };

export default function KioskSettingsPanel({ initial, revision: initialRevision, curationRooms, onUnsavedChange, saveRef }: { initial: SettingsStoreState; revision: string; curationRooms: Record<CurationFloor, CurationRoomInfo[]>; onUnsavedChange?: (unsaved: boolean) => void; /** The studio's "Save draft" before leaving: resolves to the reason it failed, or null. */ saveRef?: { current: (() => Promise<string | null>) | null } }) {
  const { language, say } = useSay();
  const [draft, setDraft] = useState<KioskSettings>(initial.draft);
  const [published, setPublished] = useState<KioskSettings>(initial.published);
  const [savedDraft, setSavedDraft] = useState<KioskSettings>(initial.draft);
  const [revision, setRevision] = useState(initialRevision);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Text | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState('');
  const toggle = (name: string) => setOpen(current => current === name ? '' : name);
  const steppingChanged = JSON.stringify(draft.lowReachStepping) !== JSON.stringify(published.lowReachStepping);
  const changed = [
    ...groups.flatMap(group => group.items).filter(item => draft[item.key] !== published[item.key]).map(item => say(item.en, item.ar)),
    ...(draft.lowReachStripHeight !== published.lowReachStripHeight ? [say('the size of the Low reach panel', 'حجم لوحة الوصول المنخفض')] : []),
    ...(steppingChanged ? [say('the rooms for Next and Previous', 'غرف زري التالي والسابق')] : []),
  ];
  // "Unsaved" = edits the server does not hold yet (draft differs from the last saved or published draft); `changed` above is draft vs published.
  const unsaved = JSON.stringify(draft) !== JSON.stringify(savedDraft);
  useEffect(() => { onUnsavedChange?.(unsaved); }, [unsaved, onUnsavedChange]);
  const height = draft.lowReachStripHeight;
  const heightValid = Number.isInteger(height) && height >= LOW_REACH_STRIP_MIN && height <= LOW_REACH_STRIP_MAX;
  const setHeight = (next: number) => setDraft(current => ({ ...current, lowReachStripHeight: next }));

  async function submit(action: 'save' | 'publish'): Promise<string | null> {
    const sent = draft;
    setBusy(true); setError('');
    setStatus(action === 'publish' ? { en: 'Publishing…', ar: 'جارٍ النشر…' } : { en: 'Saving draft…', ar: 'جارٍ الحفظ…' });
    try {
      const response = await fetch('/api/admin/settings', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CMS-Editor': '1' },
        body: JSON.stringify({ action, settings: draft, revision }),
      });
      const result = await response.json();
      if (!response.ok || result.error) throw new Error(result.error || `Request failed (${response.status})`);
      setRevision(result.revision); setPublished(result.published); setSavedDraft(sent);
      if (action === 'publish' && typeof BroadcastChannel !== 'undefined') { const channel = new BroadcastChannel('wayfinding-navigation-publication'); channel.postMessage({ settings: true }); channel.close(); }
      setStatus(action === 'publish' ? { en: 'Published. Open screens pick this up on their next load.', ar: 'تم النشر. تأخذ الشاشات المفتوحة التغيير عند تحميلها التالي.' } : { en: 'Draft saved; the screens are unchanged.', ar: 'حُفظت المسودة. لم تتغير الشاشات.' });
      return null;
    } catch (reason) {
      setStatus({ en: 'Save failed. Nothing was applied.', ar: 'فشل الحفظ. لم يُطبَّق شيء.' });
      const message = reason instanceof Error ? reason.message : String(reason);
      setError(message);
      return message;
    } finally { setBusy(false); }
  }
  useEffect(() => { if (saveRef) saveRef.current = () => submit('save'); });

  const range = say(`From ${LOW_REACH_STRIP_MIN} to ${LOW_REACH_STRIP_MAX} percent.`, `من ${LOW_REACH_STRIP_MIN} إلى ${LOW_REACH_STRIP_MAX} بالمئة.`);
  return <div className="studio two-steps kiosk-page" dir={getDirection(language)} data-testid="kiosk-settings">
    <Step number={1} title={say('Change what you need', 'غيّر ما تريد')}>
      <div className="st-main">
        {groups.map(group => <section key={group.en}><h4>{say(group.en, group.ar)}</h4>
          {group.items.map(item => <Switch key={item.key} testid={item.id} label={say(item.en, item.ar)} checked={draft[item.key]} onChange={on => setDraft(current => ({ ...current, [item.key]: on }))}
            help={<>{say(item.helpEn, item.helpAr)}{draft[item.key] !== published[item.key] && ` ${published[item.key] ? say('Visitors have it on now.', 'هو مفعّل للزوار الآن.') : say('Visitors have it off now.', 'هو متوقف للزوار الآن.')}`}</>} />)}
        </section>)}
        <section><h4>{say('Low reach', 'الوصول المنخفض')}</h4>
          <Row title={say('Size of the panel', 'حجم اللوحة')} testid="kiosk-row-height" value={heightValid && `${height}%`} open={open === 'height'} onToggle={() => toggle('height')} error={heightValid ? undefined : range}>
            <label className="kiosk-height">{say('How much of the screen it uses', 'كم تشغل من الشاشة')}
              <span dir="ltr"><input type="number" inputMode="numeric" min={LOW_REACH_STRIP_MIN} max={LOW_REACH_STRIP_MAX} step={1} value={Number.isNaN(height) ? '' : height} aria-invalid={!heightValid} data-testid="setting-low-reach-height"
                onChange={event => setHeight(event.target.value === '' ? Number.NaN : Number(event.target.value))} /> %</span></label>
            <input type="range" className="kiosk-range" min={LOW_REACH_STRIP_MIN} max={LOW_REACH_STRIP_MAX} step={1} value={heightValid ? height : LOW_REACH_STRIP_MIN} aria-label={say('Size of the panel, percent of the screen', 'حجم اللوحة، نسبة من الشاشة')} data-testid="setting-low-reach-range" onChange={event => setHeight(Number(event.target.value))} />
            <p className="st-help">{range}{height !== published.lowReachStripHeight && ` ${say(`Visitors have ${published.lowReachStripHeight}% now.`, `لدى الزوار الآن ${published.lowReachStripHeight}%.`)}`}</p>
          </Row>
          <Row title={say('Rooms for Next and Previous', 'غرف زري التالي والسابق')} testid="kiosk-row-rooms" value={steppingSummary(draft.lowReachStepping, language)} open={open === 'rooms'} onToggle={() => toggle('rooms')}>
            <LowReachRoomsEditor value={draft.lowReachStepping} rooms={curationRooms} onChange={(next: SteppingCuration) => setDraft(current => ({ ...current, lowReachStepping: next }))} />
          </Row>
        </section>
      </div>
    </Step>
    <Step number={2} title={say('Check and publish', 'راجع وانشر')}>
      <p className="st-help" data-testid="kiosk-settings-scope">{say('These settings apply to all floors and are published separately from room content.', 'تنطبق هذه الإعدادات على كل الأدوار وتُنشر بشكل منفصل عن محتوى الغرف.')}</p>
      <Finish say={say} testid="settings" changed={changed} unsaved={unsaved} unpublished={changed.length > 0} busy={busy || !heightValid} onPublish={() => void submit('publish')} onSave={() => void submit('save')}>
        {unsaved && <p className="st-help" data-testid="kiosk-unsaved">{say('Not saved yet.', 'لم يُحفظ بعد.')}</p>}
        {error && <p className="st-error" role="alert" dir="auto">{error}</p>}
      </Finish>
      <p className="st-status" role="status" aria-live="polite" data-testid="settings-status">{status?.[language]}</p>
    </Step>
  </div>;
}
