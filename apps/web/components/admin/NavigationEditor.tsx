'use client';
// Owns: the screen of the map paths editor: the studio frame, the three steps beside the map, and asking before unsaved work is left.
// Does not own: the editing itself (paths/usePathsModel.ts) or the panels (paths/). Decision D170.
// Tests: tests/unit/navigation-editor-*.test.tsx, tests/integration/admin-floor-view.test.tsx
import { useEffect, useState } from 'react';
import { Menu } from 'lucide-react';
import { getDirection } from '@wayfinding/i18n';
import type { Language } from '@wayfinding/map-engine';
import type { Report } from './editor-model';
import { LanguageSwitch } from '../language/LanguageSwitch';
import { LeaveDialog, leaveTo, useLeaveReset } from './leave-guard';
import { VisitorPreview } from './preview/VisitorPreview';
import { Segmented, Step } from './studio/Steps';
import { CheckStep } from './paths/CheckStep';
import { ExactPanel } from './paths/ExactPanel';
import { ExpertTools, SavedDrafts, ShowOnMap } from './paths/ExpertTools';
import { Evidence, Fold } from './paths/fields';
import { JobPanel } from './paths/JobPanels';
import { PathsCanvas } from './paths/PathsCanvas';
import { usePathsModel, type FloorId, type PathsModel } from './paths/usePathsModel';
import { FLOORS, JOBS, TOOLS, type Job, type Say } from './paths/words';
import './cms.css';
import './cms-studio.css';
import './editor.css';

export { SourceEvidencePicker } from './paths/SourceEvidencePicker';

const LANGUAGE_KEY = 'wayfinding-cms-language';
const PAGES: [string, string, string, boolean?][] = [
  ['home', 'Home', 'الرئيسية'], ['shops', 'Shops', 'المحلات', true], ['rooms', 'Rooms', 'الغرف'], ['categories', 'Categories', 'الفئات'], ['points', 'Points', 'النقاط'],
  ['offers', 'Offers', 'العروض', true], ['ads', 'Ads', 'الإعلانات'], ['closures', 'Closures', 'الإغلاقات', true], ['colours', 'Map colours', 'ألوان الخريطة'], ['kiosk', 'Kiosk', 'الكشك'], ['venue', 'Settings', 'الإعدادات'], ['reports', 'Reports', 'التقارير', true],
];

export default function NavigationEditor({ floorId = 'GF', onFloor }: { floorId?: FloorId; onFloor?: (floorId: FloorId) => void }) {
  const model = usePathsModel(floorId);
  const { session, job, setJob, unsaved, draftKey, selection, nodeSelection, inspect, unfinishedDrawing, message, busy, changed, maskPoints, bendPoints, mode, cursor, frames, isGraphCurrent, view, setView } = model;
  const [language, setLanguageState] = useState<Language>('en');
  const [menuOpen, setMenuOpen] = useState(false);
  const [wide, setWide] = useState(false);
  const [leaving, setLeaving] = useState<{ url: string } | { floor: FloorId } | null>(null);
  const [leaveFailed, setLeaveFailed] = useState(false);
  useLeaveReset();
  useEffect(() => { try { if (window.localStorage.getItem(LANGUAGE_KEY) === 'ar') setLanguageState('ar'); } catch { /* no storage: English */ } }, []);
  const setLanguage = (next: Language) => { setLanguageState(next); try { window.localStorage.setItem(LANGUAGE_KEY, next); } catch { /* kept until the page is left */ } };
  const t: Say = (en, ar) => language === 'ar' ? ar : en;
  // Pressing a path or a point before choosing a job means "Move a path".
  useEffect(() => { if (!job && (selection.size || nodeSelection.size || inspect)) setJob('move'); }, [selection, nodeSelection, inspect]); // eslint-disable-line react-hooks/exhaustive-deps -- only a new press starts it
  const checked = model.checkedKey === draftKey && model.live?.graph ? model.live : null;
  // The visitor preview (D169) of the paths as the check rebuilds them; a change that was not checked is checked first. Without paths the status line says why.
  const [previewing, setPreviewing] = useState<Report | null>(null);
  // The button is off while the check runs, so the dialog cannot give focus back to it by itself.
  const closePreview = () => { setPreviewing(null); window.requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-testid=paths-preview-open]')?.focus()); };
  async function openPreview() {
    const ready = checked ?? await model.run('preview');
    if (ready?.graph && !ready.previewError) setPreviewing(ready);
  }

  function chooseJob(next: Job | null) {
    if (unfinishedDrawing) { model.say('Finish or cancel the drawing first.', 'أنهِ الرسم أو ألغِه أولًا.'); return; }
    model.cancelDrawing();
    setJob(next);
    model.setMode(next === 'join' ? 'Multi-select' : 'Select');
    if (next === 'walk' || next === 'lift') model.setLayers(current => current.map((layer, index) => index === 6 ? { ...layer, visible: true } : layer));
  }
  const leave = (to: { url: string } | { floor: FloorId }) => { if (unsaved) { setLeaveFailed(false); setLeaving(to); } else go(to); };
  function go(to: { url: string } | { floor: FloorId }) { setLeaving(null); if ('floor' in to) onFloor?.(to.floor); else leaveTo(to.url); }
  async function saveAndLeave() {
    const result = await model.run('draft');
    if (result?.candidate || result?.saved) go(leaving!); else setLeaveFailed(true);
  }
  function zoom(factor: number) {
    const [x, y, w, h] = view, width = Math.max(80, Math.min(6200, w * factor)), ratio = width / w;
    setView([x + (w - width) / 2, y + (h - h * ratio) / 2, width, h * ratio]);
  }

  const dir = getDirection(language);
  const m = session ? model as PathsModel : null;
  const chosen = JOBS.find(item => item.id === job);
  return <main className="cms-shell nav-editor" dir={dir}>
    <aside className="cms-side" data-open={menuOpen || undefined} onKeyDown={event => { if (event.key === 'Escape') setMenuOpen(false); }}>
      <h1>{t('Content studio', 'استوديو المحتوى')}</h1>
      <nav className="cms-tabs" aria-label={t('Content studio pages', 'صفحات استوديو المحتوى')}>
        {PAGES.map(([id, en, ar, gap]) => <a key={id} className="cms-tab" data-gap={gap || undefined} href={`/cms?floorId=${floorId}&tab=${id}`} onClick={event => { if (!unsaved || event.metaKey || event.ctrlKey || event.shiftKey) return; event.preventDefault(); leave({ url: event.currentTarget.getAttribute('href')! }); }}>{t(en, ar)}</a>)}
        <a className="cms-tab" data-gap href="/admin" aria-current="page" onClick={event => event.preventDefault()}>{t('Map paths editor', 'محرر مسارات الخريطة')}</a>
        <a className="cms-tab" href="/" onClick={event => { if (!unsaved || event.metaKey || event.ctrlKey || event.shiftKey) return; event.preventDefault(); leave({ url: '/' }); }}>{t('Wayfinding', 'دليل المبنى')}</a>
      </nav>
    </aside>
    <div className="cms-body">
      <header className="cms-head">
        <button type="button" className="cms-menu-button" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}><Menu aria-hidden="true" />{t('Menu', 'القائمة')}</button>
        <div className="cms-head-title"><h2>{t('Change the map paths', 'تعديل مسارات الخريطة')}</h2><p>{t('Choose a job, change it, then publish.', 'اختر مهمة، عدّل، ثم انشر.')}</p></div>
        <LanguageSwitch language={language} onChange={setLanguage} />
      </header>
      {!m ? <p className="paths-loading" role="status" dir="auto">{t(...message)}</p> : <div className="studio paths" data-wide={wide || undefined}>
        <div className="paths-steps">
          <Step number={1} title={t('Choose a job', 'اختر مهمة')}>
            <Segmented label={t('Floor', 'الدور')} value={floorId} testid="paths-floor" disabled={busy} options={FLOORS.map(item => ({ value: item.value, label: t(...item.name) }))} onChange={floor => leave({ floor })} />
            {chosen ? <div className="paths-chosen"><b>{t(...chosen.name)}</b><button type="button" className="st-btn" disabled={busy} onClick={() => chooseJob(null)}>{t('Choose another job', 'اختر مهمة أخرى')}</button></div> : <>
              <p className="st-help">{t('Or press a path or a point on the map to move it.', 'أو اضغط على مسار أو نقطة في الخريطة لتحريكها.')}</p>
              <div className="paths-jobs">{JOBS.map(item => <button key={item.id} type="button" disabled={busy} onClick={() => chooseJob(item.id)}><b>{t(...item.name)}</b><small>{t(...item.help)}</small></button>)}</div>
            </>}
          </Step>
          <Step number={2} title={t('Change it', 'عدّل')} reached={!!job}>
            <div ref={m.authoringPanel as React.RefObject<HTMLDivElement>} className="paths-job">
              <JobPanel m={m} t={t} language={language} />
              <div className="paths-pair"><button type="button" className="st-btn" onClick={m.undo} disabled={!cursor || busy}>{t('Undo', 'تراجع')}</button><button type="button" className="st-btn" onClick={m.redo} disabled={cursor >= frames.length - 1 || busy}>{t('Redo', 'إعادة')}</button></div>
              <Fold title={t('Exact position and details', 'الموضع الدقيق والتفاصيل')}><ExactPanel m={m} t={t} /></Fold>
              <Evidence m={m} t={t} language={language} />
            </div>
          </Step>
          <Step number={3} title={t('Check and publish', 'افحص وانشر')}>
            <CheckStep m={m} t={t} language={language} onPreview={() => void openPreview()} />
          </Step>
          <div className="paths-more">
            <Fold title={t('Saved drafts', 'المسودات المحفوظة')}><SavedDrafts m={m} t={t} language={language} /></Fold>
            <Fold title={t('Show on the map', 'ما يظهر على الخريطة')}><ShowOnMap m={m} t={t} language={language} /></Fold>
            <Fold title={t('Expert tools', 'أدوات الخبراء')}><ExpertTools m={m} t={t} language={language} /></Fold>
          </div>
        </div>
        <section className="paths-stage" aria-label={t('Map', 'الخريطة')}>
          <p className="paths-status editor-status" role="status" dir="auto">{t(...message)}</p>
          <div className="paths-state"><span>{t(...TOOLS[mode])} · {t(`${selection.size + nodeSelection.size} chosen`, `${selection.size + nodeSelection.size} مختار`)}</span><span>{unfinishedDrawing ? bendPoints ? t('Bends not finished', 'الانحناءات لم تنتهِ') : t(`Area not finished: ${maskPoints.length} corners`, `المنطقة لم تنتهِ: ${maskPoints.length} أركان`) : unsaved ? t('Unsaved changes', 'تغييرات غير محفوظة') : changed ? t('Saved for later, not published', 'محفوظ وغير منشور') : t('No changes', 'لا تغييرات')}{!isGraphCurrent && ` · ${t('check needed', 'يلزم الفحص')}`}</span></div>
          <PathsCanvas m={m} t={t} />
          <div className="paths-zoom">
            <button type="button" onClick={() => setWide(!wide)} aria-pressed={wide}>{t('Bigger map', 'خريطة أكبر')}</button>
            <button type="button" onClick={() => zoom(1.25)}>{t('Zoom out', 'تصغير')}</button>
            <button type="button" onClick={() => zoom(0.8)}>{t('Zoom in', 'تكبير')}</button>
            <button type="button" onClick={() => setView(m.session.floor.floor.viewBox)}>{t('Whole floor', 'الدور كله')}</button>
          </div>
          <p className="paths-hint">{t('Wheel zooms · Space and drag moves the map · Shift or Ctrl adds to the choice · Drawing units, not metres', 'العجلة للتكبير · المسافة مع السحب لتحريك الخريطة · Shift أو Ctrl للإضافة · وحدات الرسم وليست أمتارًا')}</p>
        </section>
      </div>}
    </div>
    {previewing && <VisitorPreview floorId={floorId} language={language} graphs={{ [floorId]: { graph: previewing.graph, floorData: previewing.floor } }} publishing={busy}
      onClose={closePreview} onPublish={() => { setPreviewing(null); void model.run('save'); }} />}
    {leaving && <LeaveDialog language={language} busy={busy} error={leaveFailed ? t(...message) : ''} onSave={() => void saveAndLeave()} onDiscard={() => go(leaving)} onStay={() => setLeaving(null)} />}
  </main>;
}
