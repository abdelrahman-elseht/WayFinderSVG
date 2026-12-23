'use client';
// Owns: step 3: the check in plain words, a trial walk, the report, then Publish and Save for later.
import { Finish } from '../studio/Steps';
import { fmt } from './ExactPanel';
import { Fold } from './fields';
import type { PathsModel } from './usePathsModel';
import type { Say } from './words';

type Props = { m: PathsModel; t: Say; language: 'en' | 'ar' };

function Walk({ m, t, language }: Props) {
  const { session, floorId, routeStart, routeEnd, accessible, routes, split, busy, draftKey, report, setRoutes } = m;
  const rooms = session.floor.rooms.map(r => <option value={r.id} key={r.id}>{r.code} · {r.name[language]}</option>);
  return <>
    <p className="st-help">{t('A trial on your changed paths only. Safety checks are not applied here and visitors see no change.', 'تجربة على مساراتك المعدلة فقط. لا تُطبق فحوص الأمان هنا ولا يرى الزوار أي تغيير.')}</p>
    <label>{t('From room', 'من غرفة')}<select aria-label={t('Starting room', 'غرفة البداية')} value={routeStart} onChange={e => { m.setRouteStart(e.target.value); setRoutes(null); }}>{rooms}</select></label>
    <label>{t('To room', 'إلى غرفة')}<select aria-label={t('Destination room', 'غرفة الوصول')} value={routeEnd} onChange={e => { m.setRouteEnd(e.target.value); setRoutes(null); }}>{rooms}</select></label>
    <label className="paths-check"><input type="checkbox" checked={accessible} onChange={e => { m.setAccessible(e.target.checked); setRoutes(null); }} />{t('Step-free only (unknown is left out)', 'بدون درج فقط (غير المعروف مستبعد)')}</label>
    <button type="button" className="st-btn paths-main" onClick={() => void m.testRoute()} disabled={busy}>{t('Show the walk', 'اعرض الطريق')}</button>
    {floorId === 'GF' && <button type="button" className="st-btn" onClick={() => { m.setRouteStart('B03-GF-G-37'); m.setRouteEnd('B03-GF-G-42'); setRoutes(null); }}>{t('Try G-37 to G-42', 'جرّب من G-37 إلى G-42')}</button>}
    <label className="paths-check"><input type="checkbox" checked={split} onChange={e => m.setSplit(e.target.checked)} />{t('Show before and after side by side', 'عرض قبل وبعد جنبًا إلى جنب')}</label>
    {routes && <div>{(['original', 'edited'] as const).map(key => { const records = (key === 'edited' ? report?.report?.edgeEvidence : session.evidence)?.filter(e => routes[key].edgeIds.includes(e.edgeId)) || []; const distances = records.map(e => e.wallClearance).filter((d): d is number => d !== undefined); return <div className="paths-group" key={key}><b>{key === 'original' ? t('Before', 'قبل') : t('After', 'بعد')}</b><p>{routes[key].status === 'ok' ? t('A way was found', 'وُجد طريق') : t('No way found', 'لا يوجد طريق')} · {t('length', 'الطول')} {fmt(routes[key].distance, t)} · {t('paths', 'المسارات')} {routes[key].edgeIds.length}</p><p>{t('Closest to a wall', 'أقرب مسافة لجدار')}: {distances.length === routes[key].edgeIds.length && distances.length ? fmt(Math.min(...distances), t) : t('not in the earlier report', 'ليست في التقرير السابق')}</p><p>{t('Distance to the building outline: unavailable (no verified outline)', 'البعد عن حدود المبنى: غير متاح (لا توجد حدود موثقة)')}</p><p>{routes[key].reason?.[language]}</p></div>; })}{routes.key !== draftKey && <p>{t('This walk is old. Show it again.', 'هذه التجربة قديمة. اعرضها من جديد.')}</p>}</div>}
    {session.floor.rooms.filter(r => [routeStart, routeEnd].includes(r.id)).map(r => r.navigationNote && <p className="st-help" key={r.id}>{r.code}: {r.navigationNote[language]}</p>)}
  </>;
}

export function ReportPanel({ m, t }: Omit<Props, 'language'>) {
  const { live: report } = m;
  if (!report) return <p className="st-help">{t('No report yet. Check the change first.', 'لا يوجد تقرير بعد. افحص التغيير أولًا.')}</p>;
  return <details className="paths-report" open={!report.valid}><summary>{t(`Full report · ${report.changes.length} changed lines · ${report.lostRoomPairs?.length || 0} other room connections changed`, `التقرير الكامل · ${report.changes.length} خطوط متغيرة · ${report.lostRoomPairs?.length || 0} اتصالات غرف أخرى متغيرة`)}</summary>
    {report.lostRoomPairs?.length ? <p>{t('Changes in which rooms connect are listed for review; every room way in and the G-35/G-01 and G-37/G-42 routes must stay connected.', 'تُعرض تغييرات اتصال الغرف للمراجعة؛ يجب أن يبقى مدخل كل غرفة وطريقا G-35/G-01 وG-37/G-42 متصلين.')}</p> : null}
    {report.unattachedSupportedRooms?.length ? <p className="st-error">{t('Rooms with no connection', 'غرف بلا اتصال')}: {report.unattachedSupportedRooms.join(', ')}</p> : null}
    {report.roomConnections?.length ? <details><summary>{t('Room connections', 'اتصالات الغرف')} ({report.roomConnections.filter(c => c.connected).length}/{report.roomConnections.length})</summary><pre>{JSON.stringify(report.roomConnections.map(({ room, nodeId, attachment, method, incidentEdgeCount, connected }) => ({ room, nodeId, attachment, method, incidentEdgeCount, connected })), null, 2)}</pre></details> : null}
    <pre>{JSON.stringify({ changes: report.changes, errors: report.errors, validation: report.validation, backup: report.backup, candidate: report.candidate }, null, 2)}</pre>
  </details>;
}

export function CheckStep({ m, t, language, onPreview }: Props & { onPreview: () => void }) {
  const { live, checkedKey, draftKey, changed, unsaved, busy, maskPoints, savedRouteNotice, addedEdges, nodeMoves, deletedNodes, nodeMerges, authored, sourceChanged } = m;
  const touched = changed || maskPoints.length > 0;
  const changes = !touched ? [] : [
    sourceChanged && t('corridor lines', 'خطوط الممرات'),
    Object.keys(nodeMoves).length && t(`points moved: ${Object.keys(nodeMoves).length}`, `نقاط تحركت: ${Object.keys(nodeMoves).length}`),
    deletedNodes.length && t(`points removed: ${deletedNodes.length}`, `نقاط حُذفت: ${deletedNodes.length}`),
    Object.keys(nodeMerges).length && t('points merged', 'نقاط مدمجة'),
    addedEdges.length && t(`new paths: ${addedEdges.length}`, `مسارات جديدة: ${addedEdges.length}`),
    authored.addedNodes.length && t(`new points: ${authored.addedNodes.length}`, `نقاط جديدة: ${authored.addedNodes.length}`),
    Object.keys(authored.edgeGeometryEdits).length && t('bends changed', 'انحناءات معدلة'),
    (authored.navigableAreaEdits.length || maskPoints.length) && t('walking area', 'منطقة المشي'),
    authored.roomEntryBindings.length && t('room entrances', 'مداخل الغرف'),
  ].filter((item): item is string => !!item);
  const report = live;
  const problems = report ? (report.unattachedSupportedRooms?.length || 0) + (report.requiredRouteFailures?.length || 0) + (report.errors?.length || 0) : 0;
  const verdict = !touched && !report ? t('Nothing changed yet.', 'لم يتغير شيء بعد.') : !report ? t('Not checked yet.', 'لم يُفحص بعد.')
    : checkedKey !== draftKey && changed ? t('Changed since the last check. Check again.', 'تغير بعد آخر فحص. افحص مرة أخرى.')
    : report.previewError ? t('The safety check stopped the rebuild.', 'أوقف فحص الأمان إعادة البناء.')
    : problems ? t('Checked: there are problems to read in the full report.', 'تم الفحص: توجد مشكلات في التقرير الكامل.')
    : report.valid && report.safetyChecked !== false ? t('Checked: no problem found.', 'تم الفحص: لا توجد مشكلة.')
    : t('Checked on the map. Safety checks are for information only; accessibility stays unknown.', 'تم الفحص على الخريطة. فحوص الأمان للعلم فقط؛ وتبقى إمكانية الوصول غير معروفة.');
  return <>
    <p><b>{verdict}</b></p>
    {touched && <button type="button" className="st-btn" onClick={() => void m.run('preview')} disabled={busy}>{t('Check the change', 'افحص التغيير')}</button>}
    {savedRouteNotice && <div className="paths-now"><p>{t('Published. Visitors now use these paths.', 'تم النشر. يستخدم الزوار الآن هذه المسارات.')}</p><button type="button" className="st-btn" onClick={() => void m.testRoute()}>{t('Show the walk on the new paths', 'اعرض الطريق على المسارات الجديدة')}</button><button type="button" className="st-btn" onClick={() => m.setSavedRouteNotice(false)}>{t('Dismiss', 'إخفاء')}</button></div>}
    <Fold title={t('Try a walk between two rooms', 'جرّب المشي بين غرفتين')}><Walk m={m} t={t} language={language} /></Fold>
    {report && <ReportPanel m={m} t={t} />}
    {touched && <Finish testid="paths" say={t} changed={changes} unsaved={unsaved} unpublished={touched} busy={busy} onPublish={() => void m.run('save')} onSave={() => void m.run('draft')} />}
    {touched && <><button type="button" className="st-later" disabled={busy} onClick={onPreview} data-testid="paths-preview-open">{t('Preview', 'معاينة')}</button>
      <p className="st-help">{t('Checks the change, then shows it as visitors will see it. Nothing is published.', 'يفحص التغيير ثم يعرضه كما سيراه الزوار. لا يُنشر شيء.')}</p></>}
  </>;
}
