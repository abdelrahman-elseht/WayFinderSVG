'use client';
// Owns: step 2, the controls of the one chosen job, and nothing else.
import { useEffect, useRef } from 'react';
import { NumberField } from './fields';
import type { PathsModel } from './usePathsModel';
import type { Say } from './words';

type Props = { m: PathsModel; t: Say; language: 'en' | 'ar' };

function Bends({ m, t }: Props) {
  const { edge, bendPoints, setBendPoints, busy, unfinishedDrawing, authored, addedEdges } = m;
  return <>
    {edge && !bendPoints && <section className="paths-group" aria-label={t('Chosen path', 'المسار المختار')}>
      <p><b>{t('Chosen path', 'المسار المختار')}</b></p>
      <button type="button" className="st-btn" onClick={m.beginBends} disabled={busy || addedEdges.some(item => item.id === edge.id)}>{t('Change the bends', 'تعديل الانحناءات')}</button>
      {authored.edgeGeometryEdits[edge.id] && <button type="button" className="st-btn" disabled={busy || unfinishedDrawing} onClick={() => { const edits = { ...authored.edgeGeometryEdits }; delete edits[edge.id]; m.commitAuthoring({ ...authored, edgeGeometryEdits: edits }, 'Bends put back¦إرجاع الانحناءات'); m.cancelDrawing(); }}>{t('Put the bends back', 'إرجاع الانحناءات')}</button>}
      {addedEdges.some(item => item.id === edge.id) && <p className="st-help">{t('This new path is straight. Publish and reload before changing its bends.', 'هذا المسار الجديد مستقيم. انشر ثم أعد التحميل قبل تعديل انحناءاته.')}</p>}
    </section>}
    {bendPoints && <section className="paths-group" aria-label={t('Bends', 'الانحناءات')}>
      <p>{t('Press the map to add a bend. The two ends stay on their points.', 'اضغط على الخريطة لإضافة انحناءة. يبقى الطرفان على نقطتيهما.')}</p>
      <ol className="paths-list">{bendPoints.map((point, index) => { const anchored = index === 0 || index === bendPoints.length - 1; return <li key={index}><span>{anchored ? t('End (fixed)', 'طرف (ثابت)') : `${t('Bend', 'انحناءة')} ${index}`}</span><div className="paths-pair">{[0, 1].map(axis => <NumberField key={axis} label={axis ? 'Y' : 'X'} name={t(`Bend ${index} ${axis ? 'Y' : 'X'}`, `انحناءة ${index} ${axis ? 'Y' : 'X'}`)} value={point[axis]} disabled={anchored || busy} onCommit={value => setBendPoints(bendPoints.map((old, i) => i === index ? old.map((v, a) => a === axis ? value : v) as typeof old : old))} />)}</div>{!anchored && <button type="button" className="st-btn" disabled={busy} onClick={() => setBendPoints(bendPoints.filter((_, i) => i !== index))}>{t(`Remove bend ${index}`, `حذف الانحناءة ${index}`)}</button>}</li>; })}</ol>
      <div className="paths-pair"><button type="button" className="st-btn paths-main" disabled={busy} onClick={m.finishBends}>{t('Finish bends', 'إنهاء الانحناءات')}</button><button type="button" className="st-btn" disabled={busy} onClick={m.cancelDrawing}>{t('Cancel bends', 'إلغاء الانحناءات')}</button></div>
    </section>}
  </>;
}

function Join({ m, t, language }: Props) {
  const { session, node, busy, mode, entryRoom, selectedNodeIds, chooseTool, cancelDrawing } = m;
  return <>
    <p className="st-help">{t('Press one point, then another. Then press Join.', 'اضغط على نقطة ثم على أخرى، ثم اضغط «وصل».')}</p>
    <p>{t('Points chosen:', 'النقاط المختارة:')} {selectedNodeIds.size}</p>
    <button type="button" className="st-btn paths-main" onClick={m.connectSelectedNodes} disabled={selectedNodeIds.size !== 2 || busy}>{t('Join these points', 'وصل النقطتين')}</button>
    {selectedNodeIds.size > 1 && <button type="button" className="st-btn" onClick={m.mergeSelectedNodes} disabled={busy}>{t('Merge points in the same spot', 'دمج النقاط المتطابقة')}</button>}
    <button type="button" className="st-btn" disabled={busy} onClick={() => chooseTool('Add junction')}>{t('Add a point', 'إضافة نقطة')}</button>
    <label>{t('Room entrance for', 'مدخل غرفة')}<select aria-label={t('Entrance room', 'غرفة المدخل')} value={entryRoom} disabled={busy} onChange={event => m.setEntryRoom(event.target.value)}><option value="">{t('Choose room', 'اختر غرفة')}</option>{session.floor.rooms.map(room => <option value={room.id} key={room.id}>{room.code} - {room.name[language]}</option>)}</select></label>
    <button type="button" className="st-btn" disabled={busy || !entryRoom} onClick={() => chooseTool('Add room entry')}>{t('Add this room entrance', 'إضافة مدخل الغرفة')}</button>
    {node && (node.type === 'entrance' || node.type === 'door') && <button type="button" className="st-btn" disabled={busy || !entryRoom} onClick={m.bindSelectedEntry}>{t('Link chosen entrance to this room', 'ربط المدخل المختار بالغرفة')}</button>}
    {(mode === 'Add junction' || mode === 'Add room entry') && <p className="paths-now">{t('Press the map to place it.', 'اضغط على الخريطة لوضعه.')} <button type="button" className="st-btn" disabled={busy} onClick={cancelDrawing}>{t('Cancel placing', 'إلغاء الوضع')}</button></p>}
  </>;
}

function Walk({ m, t }: Props) {
  const { busy, mode, maskOperation, maskPoints, setMaskPoints, selectedMask, authored, unfinishedDrawing, chooseTool, cancelDrawing, maskError } = m;
  const drawing = mode === 'Draw walkable mask';
  return <>
    <div className="st-seg" role="group" aria-label={t('Add or cut', 'إضافة أو اقتطاع')}>{(['add', 'subtract'] as const).map(value => <button key={value} type="button" aria-pressed={maskOperation === value} disabled={busy} onClick={() => m.setMaskOperation(value)}>{value === 'add' ? t('Add area', 'إضافة منطقة') : t('Cut area', 'اقتطاع منطقة')}</button>)}</div>
    <p className="st-help">{t('A new area cannot reach outside the green areas that exist.', 'لا يمكن للمنطقة الجديدة أن تتجاوز المناطق الخضراء الحالية.')}</p>
    {!drawing && <button type="button" className="st-btn paths-main" disabled={busy} onClick={() => chooseTool('Draw walkable mask')}>{t('Start drawing', 'ابدأ الرسم')}</button>}
    {drawing && <section className="paths-group" aria-label={t('Area drawing', 'رسم المنطقة')}>
      <p>{t('Press the corners in order. To close: press the first corner, double-press the last, press Enter, or Finish.', 'اضغط على الأركان بالترتيب. للإغلاق: اضغط الركن الأول، أو اضغط الأخير مرتين، أو Enter، أو «إنهاء».')}</p>
      <p aria-live="polite"><b>{t(`Corners: ${maskPoints.length}`, `الأركان: ${maskPoints.length}`)}</b></p>
      <div className="paths-pair"><button type="button" className="st-btn paths-main" disabled={busy} onClick={() => { m.finishMask(); }}>{t('Finish area', 'إنهاء المنطقة')}</button><button type="button" className="st-btn" disabled={busy} onClick={cancelDrawing}>{t('Cancel area', 'إلغاء المنطقة')}</button></div>
      {maskError && <p className="st-error" role="alert">{t(maskError[0], maskError[1])}</p>}
      <ol className="paths-list">{maskPoints.map((point, index) => <li key={index}><span>{t('Corner', 'ركن')} {index + 1}</span><div className="paths-pair">{[0, 1].map(axis => <NumberField key={axis} label={axis ? 'Y' : 'X'} name={t(`Corner ${index + 1} ${axis ? 'Y' : 'X'}`, `ركن ${index + 1} ${axis ? 'Y' : 'X'}`)} value={point[axis]} disabled={busy} onCommit={value => setMaskPoints(maskPoints.map((old, i) => i === index ? old.map((v, a) => a === axis ? value : v) as typeof old : old))} />)}</div><button type="button" className="st-btn" disabled={busy} onClick={() => setMaskPoints(maskPoints.filter((_, i) => i !== index))}>{t(`Remove corner ${index + 1}`, `حذف الركن ${index + 1}`)}</button></li>)}</ol>
    </section>}
    {authored.navigableAreaEdits.length > 0 && <>
      <label>{t('Areas you drew', 'المناطق التي رسمتها')}<select aria-label={t('Drawn area', 'منطقة مرسومة')} value={selectedMask} onChange={event => m.setSelectedMask(event.target.value)}><option value="">{t('Choose one', 'اختر واحدة')}</option>{authored.navigableAreaEdits.map((mask, index) => <option key={mask.id} value={mask.id}>{index + 1} - {mask.operation === 'add' ? t('added', 'مضافة') : t('cut', 'مقتطعة')} - {mask.polygon.length} {t('corners', 'أركان')}</option>)}</select></label>
      <div className="paths-pair">
        <button type="button" className="st-btn" disabled={busy || unfinishedDrawing || !authored.navigableAreaEdits.some(mask => mask.id === selectedMask)} onClick={() => { const mask = authored.navigableAreaEdits.find(item => item.id === selectedMask); if (!mask) return; cancelDrawing(); m.setEditingMaskId(mask.id); setMaskPoints(mask.polygon.map(point => [...point] as typeof point)); m.setMaskOperation(mask.operation); m.setAuthorSource(mask.sourceReference); m.setAuthorNote(mask.note); m.setMode('Draw walkable mask'); m.setLayers(current => current.map((layer, index) => index === 6 ? { ...layer, visible: true } : layer)); }}>{t('Change this area', 'تعديل المنطقة')}</button>
        <button type="button" className="st-btn" disabled={busy || unfinishedDrawing || !selectedMask} onClick={() => { m.commitAuthoring({ ...authored, navigableAreaEdits: authored.navigableAreaEdits.filter(mask => mask.id !== selectedMask) }, 'Removed a drawn area¦حذف منطقة مرسومة'); m.setSelectedMask(''); cancelDrawing(); }}>{t('Remove this area', 'حذف المنطقة')}</button>
      </div>
    </>}
  </>;
}

function Lift({ m, t }: Props) {
  const { floorId, busy, mode, transitionType, transitionId, transitionName, transitionDirection, transitionAccessibility, transitionRestriction, transitionOptions, selectedTransition } = m;
  const first = useRef<HTMLSelectElement>(null);
  useEffect(() => { first.current?.scrollIntoView?.({ block: 'nearest' }); first.current?.focus(); }, []);
  const kind = (type: string) => type === 'escalator' ? t('Escalator', 'سلم متحرك') : t('Lift', 'مصعد');
  return <>
    <p className="st-help">{t('Place it on this floor, then add the matching one on the other floor.', 'ضعه في هذا الدور، ثم أضف المقابل له في الدور الآخر.')}</p>
    <label>{t('Kind', 'النوع')}<select aria-label={t('Lift or escalator', 'مصعد أو سلم متحرك')} ref={first} data-transition-kind value={transitionType} disabled={busy || mode === 'Add transition landing'} onChange={event => { m.setTransitionType(event.target.value as 'escalator' | 'elevator'); m.setTransitionId(''); m.setTransitionName(''); }}>{floorId !== '02' && <option value="escalator">{t('Escalator', 'سلم متحرك')}</option>}<option value="elevator">{t('Lift', 'مصعد')}</option></select></label>
    <label>{t('Matching one on another floor', 'المقابل له في دور آخر')}<select aria-label={t('Pair with landing', 'اربطه بمقابل')} value={transitionId} disabled={busy} onChange={event => { const candidate = transitionOptions.find(item => item.transitionId === event.target.value); m.setTransitionId(event.target.value); m.setTransitionName(candidate?.transitionName || ''); if (candidate) { m.setTransitionType(candidate.type); m.setTransitionAccessibility(candidate.transitionAccessibility); m.setTransitionRestriction(candidate.transitionRestriction); m.setTransitionDirection(candidate.transitionDirection ?? ''); } }}><option value="">{t('A new one', 'جديد')}</option>{transitionOptions.map(candidate => <option key={candidate.transitionId} value={candidate.transitionId}>{candidate.transitionName} · {t('floor', 'الدور')} {candidate.floorId} · {kind(candidate.type)}</option>)}</select></label>
    <label>{t('Name', 'الاسم')}<input aria-label={t('Lift or escalator name', 'اسم المصعد أو السلم')} data-transition-name dir="auto" value={transitionName} disabled={busy || !!selectedTransition} maxLength={80} onChange={event => m.setTransitionName(event.target.value)} /></label>
    {transitionType === 'escalator' && <label>{t('Direction', 'الاتجاه')}<select aria-label={t('Direction', 'الاتجاه')} data-transition-direction value={transitionDirection} disabled={busy || !!selectedTransition} onChange={event => m.setTransitionDirection(event.target.value as 'up' | 'down' | '')}><option value="">{t('Choose up or down', 'اختر صاعد أو نازل')}</option><option value="up">{t('Goes up', 'صاعد')}</option><option value="down">{t('Goes down', 'نازل')}</option></select></label>}
    <label>{t('Step-free access', 'دخول بدون درج')}<select aria-label={t('Step-free access', 'دخول بدون درج')} value={transitionAccessibility} disabled={busy || !!selectedTransition} onChange={event => m.setTransitionAccessibility(event.target.value as 'confirmed' | 'inaccessible' | 'unknown')}><option value="unknown">{t('Unknown', 'غير معروف')}</option><option value="confirmed">{t('Confirmed step-free', 'مؤكد بدون درج')}</option><option value="inaccessible">{t('Not step-free', 'به درج')}</option></select></label>
    <label>{t('Open or closed', 'مفتوح أو مغلق')}<select aria-label={t('Open or closed', 'مفتوح أو مغلق')} value={transitionRestriction} disabled={busy || !!selectedTransition} onChange={event => m.setTransitionRestriction(event.target.value as 'open' | 'closed' | 'unknown')}><option value="unknown">{t('Unknown', 'غير معروف')}</option><option value="open">{t('Open', 'مفتوح')}</option><option value="closed">{t('Closed', 'مغلق')}</option></select></label>
    <button type="button" className="st-btn paths-main" disabled={busy} onClick={m.beginTransitionPlacement}>{t('Place it on the map', 'ضعه على الخريطة')}</button>
    {mode === 'Add transition landing' && <p className="paths-now">{t('Press inside the green walking area.', 'اضغط داخل منطقة المشي الخضراء.')} <button type="button" className="st-btn" disabled={busy} onClick={m.cancelDrawing}>{t('Cancel placing', 'إلغاء الوضع')}</button></p>}
  </>;
}

export function JobPanel(props: Props) {
  const { m, t } = props;
  const { job, busy } = m;
  const nothing = !m.selectedIds.size && !m.selectedNodeIds.size;
  return <>
    {job === 'move' && <>
      <p className="st-help">{t('Drag a point, or use the arrow keys. Press a path to change its bends.', 'اسحب نقطة أو استخدم الأسهم. اضغط على مسار لتعديل انحناءاته.')}</p>
      <Bends {...props} />
    </>}
    {job === 'join' && <Join {...props} />}
    {job === 'fix' && <>
      <p className="st-help">{t('Press a point, then Remove. Or cut a blocked place out of the walking area.', 'اضغط على نقطة ثم «حذف». أو اقتطع المكان المغلق من منطقة المشي.')}</p>
      <button type="button" className="st-btn paths-main" onClick={m.remove} disabled={nothing || busy}>{t('Remove', 'حذف')}</button>
      <button type="button" className="st-btn" disabled={busy} onClick={() => { m.setMaskOperation('subtract'); m.setJob('walk'); m.chooseTool('Draw walkable mask'); }}>{t('Close off an area', 'إغلاق منطقة')}</button>
    </>}
    {job === 'walk' && <Walk {...props} />}
    {job === 'lift' && <Lift {...props} />}
    {job !== 'walk' && m.mode === 'Draw walkable mask' && <Walk {...props} />}
  </>;
}
