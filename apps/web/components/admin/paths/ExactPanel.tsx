'use client';
// Owns: "Exact position and details": numbers, movement steps and facts about what is chosen.
import { NumberField } from './fields';
import type { PathsModel } from './usePathsModel';
import type { Say } from './words';

export const fmt = (value: number | undefined, t: Say) => value === undefined || !Number.isFinite(value) ? t('Unavailable', 'غير متاح') : value.toFixed(3);

export function ExactPanel({ m, t }: { m: PathsModel; t: Say }) {
  const { session, spines, selected, stats, delta, grid, node, edge, edgeEvidence, graph, busy, editable, editableNodeIds, selectedIds, selectedNodeIds, nodeSelection, selection, selectedDiagnostic, selectedNodeWalls, dx, dy, nudge, move } = m;
  return <>
    <p className="st-help">{t('All numbers are drawing units, not metres.', 'كل الأرقام بوحدات الرسم وليست أمتارًا.')}</p>
    <div aria-live="polite" role="group" aria-label={t('Selection targets', 'العناصر المختارة')}>
      <b>{t(`Chosen to move or remove: ${selectedIds.size + selectedNodeIds.size}`, `المختار للتحريك أو الحذف: ${selectedIds.size + selectedNodeIds.size}`)}</b>
      <ul className="paths-list">{[...selectedIds].map(id => <li key={`source:${id}`}>{t('Line handle', 'مقبض الخط')} <code dir="ltr">{id}</code></li>)}{[...selectedNodeIds].map(id => <li key={`graph:${id}`}>{t('Point', 'النقطة')} <code dir="ltr">{id}</code></li>)}</ul>
      {!!selectedIds.size && <p className="st-help">{t('The ends of a line can move but cannot be removed. Press again to reach a point underneath; Tab then Enter or Space chooses one; Shift or Ctrl adds.', 'يمكن تحريك طرفي الخط ولا يمكن حذفهما. اضغط مرة أخرى للوصول إلى نقطة تحتها؛ Tab ثم Enter أو المسافة للاختيار؛ Shift أو Ctrl للإضافة.')}</p>}
    </div>
    {stats && <>
      <dl><dt>{t('Line handles chosen', 'مقابض مختارة')}</dt><dd>{stats.count}</dd><dt>{t('Box around them', 'المستطيل المحيط')}</dt><dd dir="ltr">{stats.bounds.map(value => fmt(value, t)).join(', ')}</dd><dt>{t('Average X / Y', 'متوسط X / Y')}</dt><dd dir="ltr">{stats.average.map(value => fmt(value, t)).join(' / ')}</dd><dt>{t('Dragged by', 'مسافة السحب')}</dt><dd dir="ltr">{delta.map(v => fmt(grid ? Math.round(v / grid) * grid : v, t)).join(' / ')}</dd></dl>
      {selected.length === 1 && <><code dir="ltr">{selected[0].id}</code><div className="paths-pair">{[0, 1].map(axis => <NumberField key={`${selected[0].id}-${axis}`} label={axis ? 'Y' : 'X'} name={t(`Handle ${axis ? 'Y' : 'X'}`, `المقبض ${axis ? 'Y' : 'X'}`)} value={selected[0].point[axis]} disabled={busy || !editable} onCommit={value => move(axis === 0 ? value - selected[0].point[0] : 0, axis === 1 ? value - selected[0].point[1] : 0)} />)}</div></>}
      <button type="button" className="st-btn" onClick={m.resetSelected} disabled={!selectedIds.size}>{t('Put chosen handles back', 'إرجاع المقابض المختارة')}</button>
      {selectedDiagnostic?.map(d => <div className="paths-group" key={d.id}><b dir="ltr">{d.id}</b><div>{t('Distance to wall', 'البعد عن الجدار')}: {fmt(d.wallClearance ?? undefined, t)}</div><div>{t('Distance to edge of walking area', 'البعد عن حد منطقة المشي')}: {fmt(d.walkableBoundaryClearance ?? undefined, t)}</div><div>{d.tests ? d.tests.safe ? t('Checked', 'تم الفحص') : t('Problems found', 'وُجدت مشكلات') : t('Not checked', 'لم يُفحص')}</div>{d.tests && !d.tests.safe && <pre>{JSON.stringify(d.tests, null, 2)}</pre>}</div>)}
      <details><summary>{t('Drawing sources', 'مصادر الرسم')}</summary><pre>{[...new Set(spines.filter(s => selected.some(c => c.spine === s.id)).flatMap(s => s.sourceReferences))].join('\n')}</pre></details>
    </>}
    {node && <>
      <code dir="ltr">{node.id}</code>
      <dl><dt>{t('Kind', 'النوع')}</dt><dd dir="ltr">{node.type === 'junction' ? t('point', 'نقطة') : node.type}</dd><dt>{t('Position', 'الموضع')}</dt><dd dir="ltr">{node.point.map(value => fmt(value, t)).join(', ')}</dd><dt>{t('Room', 'الغرفة')}</dt><dd dir="ltr">{node.roomId || t('None', 'لا يوجد')}</dd><dt>{t('Nearest wall', 'أقرب جدار')}</dt><dd>{fmt(selectedNodeWalls, t)} {t('drawing units', 'وحدة رسم')}</dd><dt>{t('Points chosen', 'النقاط المختارة')}</dt><dd>{nodeSelection.size}</dd></dl>
      {nodeSelection.size === 1 && <div className="paths-pair">{[0, 1].map(axis => <NumberField key={`${node.id}-${axis}`} label={axis ? 'Y' : 'X'} name={t(`Point ${axis ? 'Y' : 'X'}`, `النقطة ${axis ? 'Y' : 'X'}`)} value={node.point[axis]} disabled={busy || !editableNodeIds.has(node.id)} onCommit={value => move(axis ? 0 : value - node.point[0], axis ? value - node.point[1] : 0)} />)}</div>}
      <p><b>{t('Paths from this point', 'المسارات من هذه النقطة')}</b></p>{graph?.edges.filter(e => e.from === node.id || e.to === node.id).map(e => <button type="button" className="st-btn" dir="ltr" key={e.id} onClick={() => m.setInspect(e.id)}>{e.id}</button>)}
    </>}
    {(selection.size > 0 || nodeSelection.size > 0) && <>
      <div className="paths-pair"><label>{t('Move X', 'تحريك X')}<input type="number" dir="ltr" value={dx} onChange={e => m.setDx(Number(e.target.value))} /></label><label>{t('Move Y', 'تحريك Y')}<input type="number" dir="ltr" value={dy} onChange={e => m.setDy(Number(e.target.value))} /></label></div>
      <button type="button" className="st-btn" disabled={(!selectedIds.size && !selectedNodeIds.size) || busy} onClick={() => move(dx, dy)}>{t('Move by these numbers', 'تحريك بهذه الأرقام')}</button>
      <div className="paths-pair" dir="ltr"><button type="button" className="st-btn" disabled={busy} onClick={() => move(-nudge, 0)}>{t('Left', 'يسار')}</button><button type="button" className="st-btn" disabled={busy} onClick={() => move(0, -nudge)}>{t('Up', 'أعلى')}</button><button type="button" className="st-btn" disabled={busy} onClick={() => move(0, nudge)}>{t('Down', 'أسفل')}</button><button type="button" className="st-btn" disabled={busy} onClick={() => move(nudge, 0)}>{t('Right', 'يمين')}</button></div>
    </>}
    <div className="paths-pair">
      <label>{t('Arrow key step', 'خطوة الأسهم')}<select aria-label={t('Arrow key step', 'خطوة الأسهم')} value={nudge} onChange={e => m.setNudge(Number(e.target.value))}>{[1, 5, 10].map(n => <option key={n}>{n}</option>)}</select></label>
      <label>{t('Snap grid (0 = off)', 'شبكة المحاذاة (0 = بلا)')}<input type="number" dir="ltr" min="0" max="100" value={grid} onChange={e => m.setGrid(Math.max(0, Number(e.target.value)))} /></label>
    </div>
    {edge && session && <section role="region" aria-label={t('Path details', 'تفاصيل المسار')}><code dir="ltr">{edge.id}</code><dl><dt>{t('From', 'من')}</dt><dd dir="ltr">{edge.from}</dd><dt>{t('To', 'إلى')}</dt><dd dir="ltr">{edge.to}</dd><dt>{t('Length', 'الطول')}</dt><dd>{fmt(edge.distance, t)}</dd><dt>{t('Drawing lines', 'خطوط الرسم')}</dt><dd dir="ltr">{edgeEvidence?.sourceSpineIds.join(', ') || t('None linked', 'لا يوجد')}</dd></dl><details><summary>{t('Shape and drawing source', 'الشكل ومصدر الرسم')}</summary><pre>{JSON.stringify({ geometry: edge.geometry, evidence: edgeEvidence }, null, 2)}</pre></details><p className="st-help">{t('The ends stay on their points. A changed path still needs review and its accessibility becomes unknown.', 'يبقى الطرفان على نقطتيهما. المسار المعدل يحتاج مراجعة وتصبح إمكانية الوصول غير معروفة.')}</p></section>}
  </>;
}
