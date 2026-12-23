'use client';
// Owns: the closed groups: saved drafts, what is shown on the map, and every expert tool.
import { authoringEdits, emptyAuthoringEdits, type Settings } from '../editor-model';
import { api, type Mode, type PathsModel } from './usePathsModel';
import { TOOLS, type Say } from './words';

type Props = { m: PathsModel; t: Say; language: 'en' | 'ar' };
const clearChoice = (m: PathsModel) => { m.setSelection(new Set()); m.setNodeSelection(new Set()); m.setInspect(null); };

export function SavedDrafts({ m, t }: Props) {
  const { session, candidate, busy, floorId } = m;
  return <>
    <label>{t('Saved draft', 'مسودة محفوظة')}<select aria-label={t('Saved draft', 'مسودة محفوظة')} dir="ltr" value={candidate} onChange={e => m.setCandidate(e.target.value)}><option value="">{t('Choose one', 'اختر واحدة')}</option>{session.candidates.map(c => <option key={c}>{c}</option>)}</select></label>
    <button type="button" className="st-btn" disabled={!candidate || busy} onClick={async () => { try { const result = await api(floorId, 'restore', { revision: session.revision, candidate }); m.commit(result.spines, `Opened ${candidate}¦فتح ${candidate}`, result.nodeMoves || {}, result.deletedNodes || [], result.addedEdges || [], result.nodeMerges || {}, authoringEdits(result)); m.cancelDrawing(); m.setSelectedMask(''); clearChoice(m); m.say('Saved draft opened, with its areas, points, room entrances and bends. Publish includes them.', 'فُتحت المسودة بمناطقها ونقاطها ومداخلها وانحناءاتها. النشر يشملها.'); } catch (error) { m.say(String(error), String(error)); } }}>{t('Open this draft', 'افتح المسودة')}</button>
    <button type="button" className="st-btn" onClick={() => void m.run('draft')} disabled={busy || !m.changed && !m.maskPoints.length}>{t('Save a draft now', 'احفظ مسودة الآن')}</button>
  </>;
}

export function ShowOnMap({ m, t }: Props) {
  const { layers, setLayers } = m;
  const update = (i: number, part: object) => setLayers(current => current.map((l, j) => j === i ? { ...l, ...part } : l));
  return <>
    {layers.map((layer, i) => { const name = t(layer.name, layer.ar); return <div className="paths-layer" role="group" aria-label={name} key={layer.name}>
      <label className="paths-check"><input type="checkbox" aria-label={t(`${layer.name} visibility`, `إظهار ${layer.ar}`)} checked={layer.visible} disabled={i === 5} onChange={e => update(i, { visible: e.target.checked })} />{name}</label>
      <input type="color" aria-label={t(`${layer.name} color`, `لون ${layer.ar}`)} value={layer.color} onChange={e => update(i, { color: e.target.value })} />
      <button type="button" aria-label={t(`${layer.name} lock`, `قفل ${layer.ar}`)} aria-pressed={layer.locked} disabled={![0, 1, 2].includes(i)} onClick={() => update(i, { locked: !layer.locked })}>{layer.locked ? t('Locked', 'مقفل') : t('Lock', 'قفل')}</button>
      <label className="paths-check"><input type="checkbox" aria-label={t(`${layer.name} selectable`, `اختيار ${layer.ar}`)} checked={layer.selectable} disabled={[4, 5, 7].includes(i)} onChange={e => update(i, { selectable: e.target.checked })} />{t('can choose', 'يمكن اختياره')}</label>
    </div>; })}
    <label className="paths-check"><input type="checkbox" checked={m.compare} onChange={e => m.setCompare(e.target.checked)} />{t('Show the lines as they were', 'إظهار الخطوط كما كانت')}</label>
    <label className="paths-check"><input type="checkbox" checked={m.showNearbyWalls} onChange={e => m.setShowNearbyWalls(e.target.checked)} />{t('Show nearby walls (red = touching)', 'إظهار الجدران القريبة (الأحمر = ملامسة)')}</label>
  </>;
}

export function ExpertTools({ m, t, language }: Props) {
  const { session, floorId, mode, busy, spines, graph, evidence, edge, spineFilter, typeFilter, roomFilter, connectionFilter, setSpineFilter, settings, frames, cursor, sourceAnchors, connectionStart, connectionEnd, connectionEvidence, connectionNote, drawPoints, authored } = m;
  const tools: Mode[] = ['Select', 'Multi-select', 'Lasso', 'Add source control', 'Measure clearance', 'Draw corridor'];
  const anchors = sourceAnchors.map(a => <option key={a.id}>{a.id}</option>);
  return <>
    <div className="paths-grid" role="group" aria-label={t('Tools', 'الأدوات')}>{tools.map(tool => <button key={tool} type="button" className="st-btn" disabled={busy} aria-pressed={mode === tool} onClick={() => m.chooseTool(tool)}>{t(...TOOLS[tool])}</button>)}</div>
    <h4>{t('Choose by filter', 'الاختيار بالتصفية')}</h4>
    <label>{t('Corridor line', 'خط الممر')}<select aria-label={t('Corridor line', 'خط الممر')} dir="ltr" value={spineFilter} onChange={e => setSpineFilter(e.target.value)}><option value="">{t('All lines', 'كل الخطوط')}</option>{spines.map(s => <option key={s.id} value={s.id}>{s.index} · {s.id}</option>)}</select></label>
    <label>{t('Kind of point', 'نوع النقطة')}<select aria-label={t('Kind of point', 'نوع النقطة')} value={typeFilter} onChange={e => m.setTypeFilter(e.target.value)}><option value="all">{t('All', 'الكل')}</option><option value="control">{t('Line handles', 'مقابض الخطوط')}</option><option value="graph">{t('All points', 'كل النقاط')}</option><option value="junction">{t('Where paths meet', 'ملتقى المسارات')}</option><option value="room">{t('Room entrances', 'مداخل الغرف')}</option><option value="candidate-entry">{t('Entrances added here', 'مداخل مضافة هنا')}</option><option value="transition">{t('Lifts and escalators', 'المصاعد والسلالم')}</option></select></label>
    <label>{t('Room', 'الغرفة')}<select aria-label={t('Room filter', 'تصفية الغرفة')} value={roomFilter} onChange={e => m.setRoomFilter(e.target.value)}><option value="">{t('All rooms', 'كل الغرف')}</option>{session.floor.rooms.map(r => <option key={r.id} value={r.id}>{r.code} · {r.name[language]}</option>)}</select></label>
    <label>{t('Joined or not', 'متصلة أم لا')}<select aria-label={t('Joined or not', 'متصلة أم لا')} value={connectionFilter} onChange={e => m.setConnectionFilter(e.target.value)}><option value="all">{t('All', 'الكل')}</option><option value="connected">{t('Joined', 'متصلة')}</option><option value="isolated">{t('On their own', 'منفردة')}</option></select></label>
    <div className="paths-grid">
      <button type="button" className="st-btn" onClick={m.selectAll}>{t('Choose all shown', 'اختر كل الظاهر')}</button>
      <button type="button" className="st-btn" aria-label={t('Clear selection', 'إلغاء الاختيار')} onClick={() => clearChoice(m)}>{t('Clear selection', 'إلغاء الاختيار')}</button>
      <button type="button" className="st-btn" onClick={m.selectSpine}>{t('Choose the handles of the line', 'اختر مقابض الخط')}</button>
      <button type="button" className="st-btn" onClick={() => { const owner = spines.find(s => s.id === spineFilter); const edgeIds = evidence?.filter(e => owner && e.sourceSpineIds.includes(owner.index)).map(e => e.edgeId) || []; const nodes = [...new Set(graph?.edges.filter(e => edgeIds.includes(e.id)).flatMap(e => [e.from, e.to]) || [])]; m.say(`Points on ${spineFilter}: ${nodes.join(', ')}. Change the line's handles to move them.`, `نقاط الخط ${spineFilter}: ${nodes.join('، ')}. عدّل مقابض الخط لتحريكها.`); m.setInspect(nodes[0] || null); }}>{t('Show the points on the line', 'اعرض نقاط الخط')}</button>
      <button type="button" className="st-btn" disabled={!spineFilter || busy} onClick={() => { m.commit(spines.map(s => s.id === spineFilter ? session.spines.find(o => o.id === s.id)! : s), `Put back ${spineFilter}¦إرجاع ${spineFilter}`); m.setSelection(new Set()); }}>{t('Put the chosen line back', 'إرجاع الخط المختار')}</button>
      {floorId === 'GF' && <button type="button" className="st-btn" disabled={!spines.find(s => s.id === spineFilter && s.kind === 'connection') || busy} onClick={() => { m.commit(spines.filter(s => s.id !== spineFilter), `Removed line ${spineFilter}¦حذف الخط ${spineFilter}`); setSpineFilter(''); m.setSelection(new Set()); }}>{t('Remove the added line', 'حذف الخط المضاف')}</button>}
    </div>
    <label>{t('Find a path', 'ابحث عن مسار')}<select aria-label={t('Choose a path', 'اختر مسارًا')} dir="ltr" value={edge?.id || ''} disabled={busy} onChange={event => { clearChoice(m); m.setInspect(event.target.value || null); }}><option value="">—</option>{graph?.edges.filter(item => !roomFilter || [item.from, item.to].some(id => graph.nodes.find(node => node.id === id)?.roomId === roomFilter)).map(item => <option value={item.id} key={item.id}>{item.id} ({item.from} → {item.to})</option>)}</select></label>
    <details className="paths-inner" hidden={floorId !== 'GF'}><summary>{t('Add a corridor line by hand', 'إضافة خط ممر يدويًا')}</summary>
      <p className="st-help">{t('Choose the two ends and the source. “Draw a corridor line” adds points between them on the map. Nothing joins by itself.', 'اختر الطرفين والمصدر. «رسم خط ممر» يضيف نقاطًا بينهما على الخريطة. لا يُوصل شيء تلقائيًا.')}</p>
      <label>{t('Start', 'البداية')}<select aria-label={t('Start anchor', 'طرف البداية')} dir="ltr" value={connectionStart} onChange={e => m.setConnectionStart(e.target.value)}><option value="">—</option>{anchors}</select></label>
      <label>{t('End', 'النهاية')}<select aria-label={t('End anchor', 'طرف النهاية')} dir="ltr" value={connectionEnd} onChange={e => m.setConnectionEnd(e.target.value)}><option value="">—</option>{anchors}</select></label>
      <label>{t('Source', 'المصدر')}<select aria-label={t('Source line', 'خط المصدر')} dir="ltr" value={connectionEvidence} onChange={e => m.setConnectionEvidence(e.target.value)}><option value="">—</option>{session.spines.map(s => <option key={s.id}>{s.id}</option>)}</select></label>
      <label>{t('Why (20 letters or more)', 'السبب (20 حرفًا أو أكثر)')}<textarea aria-label={t('Reason for the line', 'سبب الخط')} value={connectionNote} onChange={e => m.setConnectionNote(e.target.value)} maxLength={2000} /></label>
      <p>{t(`${drawPoints.length} points in between`, `${drawPoints.length} نقاط بينهما`)}</p>
      <button type="button" className="st-btn" onClick={() => m.setDrawPoints([])}>{t('Clear drawn points', 'مسح النقاط المرسومة')}</button>
      <button type="button" className="st-btn" onClick={m.addConnection} disabled={busy}>{t('Add this line', 'أضف الخط')}</button>
    </details>
    <h4>{t('Distance to walls', 'البعد عن الجدران')}</h4>
    {(Object.keys(settings) as (keyof Settings)[]).map(key => <label key={key}>{key === 'minimum' ? t('Smallest distance to a wall', 'أقل بعد عن الجدار') : key === 'preferred' ? t('Best distance to a wall', 'البعد المفضل عن الجدار') : t('Largest move allowed', 'أقصى تحريك')}<input type="number" dir="ltr" min="0" value={settings[key]} onChange={e => m.setSettings({ ...settings, [key]: Number(e.target.value) })} /></label>)}
    <p className="st-help">{t('Keeping inside the walking area is always on. Turning and resizing are off. Distances are drawing units, not metres.', 'البقاء داخل منطقة المشي مفعّل دائمًا. التدوير وتغيير الحجم غير متاحين. المسافات بوحدات الرسم وليست أمتارًا.')}</p>
    <h4>{t('History', 'السجل')}</h4>
    <ol className="paths-list">{frames.map((f, i) => <li key={i} aria-current={cursor === i || undefined}>{t(f.label.split('¦')[0], f.label.split('¦')[1] ?? f.label)}</li>)}</ol>
    <p className="st-help">{t(`In this change: ${authored.addedNodes.length} new points, ${authored.roomEntryBindings.length} room entrances, ${authored.navigableAreaEdits.length} areas, ${Object.keys(authored.edgeGeometryEdits).length} bent paths.`, `في هذا التغيير: ${authored.addedNodes.length} نقاط جديدة، ${authored.roomEntryBindings.length} مداخل غرف، ${authored.navigableAreaEdits.length} مناطق، ${Object.keys(authored.edgeGeometryEdits).length} مسارات منحنية.`)}</p>
    <div className="paths-grid">
      <button type="button" className="st-btn" disabled={busy} onClick={() => { m.commit(session.spines, 'Put everything back¦إرجاع كل شيء', {}, [], [], {}, emptyAuthoringEdits()); m.cancelDrawing(); m.setSelectedMask(''); clearChoice(m); }}>{t('Put everything back as opened', 'إرجاع كل شيء كما فُتح')}</button>
      <button type="button" className="st-btn" onClick={m.exportDraft}>{t('Download settings (JSON)', 'تنزيل الإعدادات (JSON)')}</button>
    </div>
  </>;
}
