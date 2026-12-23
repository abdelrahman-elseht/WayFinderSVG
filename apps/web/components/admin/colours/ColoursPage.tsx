'use client';
// Owns: the Map colours page, three steps: choose a floor's colour (or add one); change its name and colour, choose its rooms or delete it; check the floor plan and publish.
// Does not own: the content draft the colours live in, saving or publishing (CmsEditor.tsx), or a single room's colour group (rooms/RoomsPage.tsx).
import { useState, type Dispatch, type SetStateAction } from 'react';
import { presentationColor, validateColorGroups, type ColorGroup, type Floor, type Room, type RoomContent } from '@wayfinding/map-engine';
import { getDirection } from '@wayfinding/i18n';
import { stableText } from '../../../lib/venue';
import { categoryColors } from '../../palette';
import { Finish, Row, Segmented, Step } from '../studio/Steps';
import { useSay } from '../studio/language';
import './colours.css';

const HEX = /^#[0-9a-f]{6}$/i;
const NEW = '';
type Props = {
  floorId: 'GF' | '01' | '02'; floor: Floor; rooms: Room[]; contents: RoomContent[]; setContents: Dispatch<SetStateAction<RoomContent[]>>;
  groups: ColorGroup[]; setGroups: Dispatch<SetStateAction<ColorGroup[]>>; published: { contents: RoomContent[]; colorGroups: ColorGroup[] };
  unsaved: boolean; unpublished: boolean; saving: boolean; status: string; error: string; onFloor: (id: 'GF' | '01' | '02') => void; onSave: () => void; onPublish: () => void;
};

export function ColoursPage({ floorId, floor, rooms, contents, setContents, groups, setGroups, published, unsaved, unpublished, saving, status, error, onFloor, onSave, onPublish }: Props) {
  const { language, say } = useSay();
  /** null: nothing chosen. NEW: a colour being added. */
  const [chosenId, setChosen] = useState<string | null>(null);
  const [name, setName] = useState(''); const [color, setColor] = useState('#2d7f74');
  const [choosing, setChoosing] = useState(false); const [deleteOpen, setDeleteOpen] = useState(false);
  const [problem, setProblem] = useState('');
  const chosen = groups.find(group => group.id === chosenId);
  const adding = chosenId === NEW;
  const choose = (id: string) => { setChosen(id); setChoosing(false); setDeleteOpen(false); setProblem(''); };
  const groupOf = (room: Room) => contents.find(item => item.id === room.contentRef)?.presentation?.colorGroupId;
  const assigned = (id: string) => contents.filter(item => item.presentation?.colorGroupId === id).length;
  const count = (n: number) => say(n === 1 ? '1 room' : `${n} rooms`, `${n} غرف`);
  const update = (patch: Partial<ColorGroup>) => setGroups(list => list.map(item => item.id === chosenId ? { ...item, ...patch } : item));

  function add() {
    const group = { id: `color-${crypto.randomUUID()}`, name: name.trim(), color };
    try { validateColorGroups([...groups, group], contents); }
    catch (reason) { setProblem(reason instanceof Error ? reason.message : String(reason)); return; }
    setGroups(list => [...list, group]); setName(''); choose(group.id);
  }
  function remove() {
    if (assigned(chosen!.id)) { setProblem(say('Take this colour off all its rooms before deleting it (Choose rooms).', 'أزل هذا اللون عن كل غرفه قبل حذفه (اختر الغرف).')); return; }
    setGroups(list => list.filter(group => group.id !== chosen!.id)); setChosen(null); setProblem('');
  }
  function assign(room: Room, on: boolean) {
    setProblem('');
    setContents(list => list.map(item => item.id === room.contentRef ? { ...item, presentation: { ...item.presentation, colorGroupId: on ? chosenId! : undefined } } : item));
  }

  const colourChanges = [...new Set([...groups, ...published.colorGroups].map(group => group.id))].filter(id => stableText(groups.find(g => g.id === id) ?? null) !== stableText(published.colorGroups.find(g => g.id === id) ?? null)).length;
  const moved = contents.filter(item => item.presentation?.colorGroupId !== published.contents.find(other => other.id === item.id)?.presentation?.colorGroupId).length;
  const strip = (list: RoomContent[]) => stableText(list.map(item => ({ ...item, presentation: { ...item.presentation, colorGroupId: undefined } })));
  const changed = [
    ...(colourChanges ? [say(colourChanges === 1 ? '1 colour' : `${colourChanges} colours`, `${colourChanges} ألوان`)] : []),
    ...(moved ? [say(`the colour of ${moved === 1 ? '1 room' : `${moved} rooms`}`, `لون ${moved} غرف`)] : []),
    ...(unpublished && strip(contents) !== strip(published.contents) ? [say('room texts or pictures on this floor', 'نصوص أو صور غرف في هذا الطابق')] : []),
  ];
  const inChosen = chosen ? rooms.filter(room => groupOf(room) === chosen.id) : [];
  const drawn = rooms.flatMap(room => room.polygon ? [{ room, polygon: room.polygon.filter(point => !!point) as [number, number][] }] : []);
  const points = drawn.flatMap(item => item.polygon);
  const [left, top] = [0, 1].map(axis => Math.min(...points.map(point => point[axis])));
  const [right, bottom] = [0, 1].map(axis => Math.max(...points.map(point => point[axis])));
  const roomName = (room: Room) => room.name[language] || room.name.en;

  return <div className="studio" dir={getDirection(language)} data-testid="colours-page">
    <Step number={1} title={say('Choose a colour', 'اختر لونًا')}>
      <Segmented label={say('Floor', 'الطابق')} testid="colours-floor" value={floorId} disabled={saving} onChange={onFloor} options={[{ value: 'GF', label: say('Ground', 'الأرضي') }, { value: '01', label: say('First', 'الأول') }, { value: '02', label: say('Second', 'الثاني') }]} />
      {groups.length ? <div className="st-group"><ul data-testid="colour-list">{groups.map(group => <li key={group.id}><button type="button" className="st-item" aria-pressed={group.id === chosenId} onClick={() => choose(group.id)}>
        <span className="colour-chip" style={{ background: group.color }} aria-hidden="true" /><span className="st-text"><b><bdi>{group.name || say('No name', 'بلا اسم')}</bdi></b><small>{count(assigned(group.id))}</small></span></button></li>)}</ul></div>
        : <p className="st-help">{say('No colours yet. One colour can be used by many rooms.', 'لا توجد ألوان بعد. يمكن استخدام اللون الواحد لغرف كثيرة.')}</p>}
      <button type="button" className="st-btn" data-testid="colour-add" aria-pressed={adding} onClick={() => choose(NEW)}>{say('Add a colour', 'أضف لونًا')}</button>
    </Step>
    <Step number={2} title={say('Change what you need', 'غيّر ما تريد')} reached={adding || !!chosen}>
      <div className="colour-head">
        <label className="st-field"><b>{say('Name', 'الاسم')}</b><input maxLength={80} dir="auto" data-testid="colour-name" value={adding ? name : chosen?.name ?? ''} onChange={event => adding ? setName(event.target.value) : update({ name: event.target.value })} /></label>
        <div className="st-field"><b>{say('Colour', 'اللون')}</b><div className="colour-values" dir="ltr">
          <input type="color" aria-label={say('Colour', 'اللون')} data-testid="colour-pick" value={adding ? color : HEX.test(chosen?.color ?? '') ? chosen!.color : '#000000'} onChange={event => adding ? setColor(event.target.value) : update({ color: event.target.value })} />
          <input maxLength={7} aria-label={say('Colour code', 'رمز اللون')} data-testid="colour-hex" value={adding ? color : chosen?.color ?? ''} onChange={event => adding ? setColor(event.target.value) : update({ color: event.target.value })} />
        </div></div>
      </div>
      {adding && <button type="button" className="st-btn" data-testid="colour-create" onClick={add}>{say('Add this colour', 'أضف هذا اللون')}</button>}
      {chosen && <>
        <b>{say('Rooms with this colour', 'الغرف بهذا اللون')}</b>
        {choosing ? <ul className="colour-rooms" data-testid="colour-choose">{rooms.map(room => <li key={room.id}><label><input type="checkbox" checked={groupOf(room) === chosen.id} data-testid={`colour-room-${room.code}`} onChange={event => assign(room, event.target.checked)} />
          <span><b>{roomName(room)}</b><small><bdi>{room.code}</bdi></small></span></label></li>)}</ul>
          : inChosen.length ? <ul className="colour-rooms">{inChosen.map(room => <li key={room.id}><b>{roomName(room)}</b><small><bdi>{room.code}</bdi></small></li>)}</ul>
          : <p className="st-help">{say('No room has this colour yet.', 'لا توجد غرفة بهذا اللون بعد.')}</p>}
        <button type="button" className="st-btn" aria-expanded={choosing} data-testid="colour-rooms-toggle" onClick={() => setChoosing(!choosing)}>{choosing ? say('Done choosing', 'انتهيت من الاختيار') : say('Choose rooms', 'اختر الغرف')}</button>
        <Row title={say('Delete this colour', 'حذف هذا اللون')} testid="colour-delete-row" open={deleteOpen} onToggle={() => setDeleteOpen(!deleteOpen)}>
          <button type="button" className="st-btn" data-danger data-testid="colour-delete" onClick={remove}>{say(`Delete “${chosen.name}”`, `احذف «${chosen.name}»`)}</button>
        </Row>
      </>}
      {problem && <p className="st-error" role="alert" dir="auto">{problem}</p>}
    </Step>
    <Step number={3} title={say('Check and publish', 'راجع وانشر')} reached={adding || !!chosen || unsaved || unpublished}>
      {points.length > 0 && <svg className="colour-map" data-testid="colour-map" role="img" aria-label={say('The floor with these colours', 'الطابق بهذه الألوان')} viewBox={`${left} ${top} ${right - left} ${bottom - top}`}>
        {drawn.map(({ room, polygon }) => <polygon key={room.id} points={polygon.map(point => `${point[0]},${point[1]}`).join(' ')} data-chosen={chosen && groupOf(room) === chosen.id || undefined}
          fill={presentationColor(contents.find(item => item.id === room.contentRef), groups) || categoryColors[room.category]} />)}
      </svg>}
      <p className="st-help">{say(`${floor.name.en} with these colours.`, `${floor.name.ar} بهذه الألوان.`)}</p>
      <Finish say={say} testid="colours" changed={changed} unsaved={unsaved} unpublished={unpublished} busy={saving} onPublish={onPublish} onSave={onSave}>
        {error && <p className="st-error" role="alert" dir="auto">{error}</p>}
      </Finish>
      <p className="st-status" role="status" aria-live="polite" data-testid="colours-status">{status}</p>
    </Step>
  </div>;
}
