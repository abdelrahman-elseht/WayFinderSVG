'use client';
// Owns: the CMS panel with the two building-level kiosk switches (direction captions, direction voice): local draft state,
// save draft / publish through /api/admin/settings, bilingual (English / Arabic) labels, keyboard-operable switches.
// Does not own: the settings store (lib/kiosk-settings-store.ts) or how the kiosk uses the values (WayfindingApp.tsx).
import { useState } from 'react';
import type { KioskSettings, SettingsStoreState } from '../../lib/kiosk-settings-store';
import './kiosk-settings.css';

const switches: { key: keyof KioskSettings; id: string; en: string; ar: string; helpEn: string; helpAr: string }[] = [
  { key: 'captionsEnabled', id: 'setting-captions', en: 'Direction captions', ar: 'ترجمة الاتجاهات النصية',
    helpEn: 'Shows the current and next step above the route bar, synced with the arrow.', helpAr: 'تعرض الخطوة الحالية والتالية فوق شريط المسار بالتزامن مع السهم.' },
  { key: 'voiceEnabled', id: 'setting-voice', en: 'Direction voice', ar: 'إرشاد الاتجاهات الصوتي',
    helpEn: 'Speaks each step as the arrow nears it, and shows the mute button to visitors.', helpAr: 'ينطق كل خطوة عند اقتراب السهم منها، ويعرض زر الكتم للزوار.' },
];

export default function KioskSettingsPanel({ initial, revision: initialRevision }: { initial: SettingsStoreState; revision: string }) {
  const [draft, setDraft] = useState<KioskSettings>(initial.draft);
  const [published, setPublished] = useState<KioskSettings>(initial.published);
  const [revision, setRevision] = useState(initialRevision);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('Loaded. Visitors see the published values.');
  const [error, setError] = useState('');
  const dirty = switches.some(item => draft[item.key] !== published[item.key]);

  async function submit(action: 'save' | 'publish') {
    setBusy(true); setError('');
    setStatus(action === 'publish' ? 'Publishing…' : 'Saving draft…');
    try {
      const response = await fetch('/api/admin/settings', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CMS-Editor': '1' },
        body: JSON.stringify({ action, settings: draft, revision }),
      });
      const result = await response.json();
      if (!response.ok || result.error) throw new Error(result.error || `Request failed (${response.status})`);
      setRevision(result.revision); setPublished(result.published);
      if (action === 'publish' && typeof BroadcastChannel !== 'undefined') { const channel = new BroadcastChannel('wayfinding-navigation-publication'); channel.postMessage({ settings: true }); channel.close(); }
      setStatus(action === 'publish' ? 'Published. Open kiosks pick this up on their next load.' : 'Draft saved; the kiosk is unchanged.');
    } catch (reason) {
      setStatus('Save failed. Nothing was applied.');
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally { setBusy(false); }
  }

  return <section className="kiosk-settings" aria-labelledby="kiosk-settings-title" data-testid="kiosk-settings">
    <h2 id="kiosk-settings-title">Kiosk directions <span lang="ar" dir="rtl">إرشادات الكشك</span></h2>
    <ul>{switches.map(item => <li key={item.key}>
      <label htmlFor={item.id}>
        <input id={item.id} type="checkbox" role="switch" checked={draft[item.key]} aria-checked={draft[item.key]} data-testid={item.id}
          onChange={event => setDraft(current => ({ ...current, [item.key]: event.target.checked }))} />
        <span><strong>{item.en} <span lang="ar" dir="rtl">{item.ar}</span></strong>
          <small>{item.helpEn}</small><small lang="ar" dir="rtl">{item.helpAr}</small>
          <small>Published: {published[item.key] ? 'on / مفعل' : 'off / متوقف'}</small></span>
      </label>
    </li>)}</ul>
    <div className="kiosk-settings-actions">
      <button type="button" disabled={busy || !dirty} onClick={() => submit('save')} data-testid="settings-save">Save draft <span lang="ar">حفظ المسودة</span></button>
      <button type="button" disabled={busy} onClick={() => submit('publish')} data-testid="settings-publish">Publish <span lang="ar">نشر</span></button>
    </div>
    <p role="status" aria-live="polite" data-testid="settings-status">{status}</p>
    {error && <p role="alert" className="kiosk-settings-error">{error}</p>}
  </section>;
}
