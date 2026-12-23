'use client';
// Owns: the "Rooms for Next and Previous" line of the Kiosk page (Low reach, D037): floor, category checks with room counts, a searchable room list
// with a 3-state control per room (follow category / include / exclude), the live "N rooms will be stepped" line, and the line's short summary.
// Controlled: the panel owns the draft and the save/publish calls.
// Does not own: validation (lib/low-reach-curation.ts, enforced again by the store), persistence, or how the kiosk steps (WayfindingApp.tsx).
// This is kiosk curation only; it makes no claim about physical access or accessibility.
import { useMemo, useState } from 'react';
import type { Language } from '@wayfinding/map-engine';
import { CURATION_CATEGORIES, CURATION_FLOORS, categoryCounts, isSteppable, type CurationCategory, type CurationFloor, type FloorCuration, type RoomOverride, type SteppingCuration } from '../../lib/low-reach-curation';
import type { CurationRoomInfo } from '../../lib/low-reach-room-ids';
import { Segmented } from './studio/Steps';
import { useSay } from './studio/language';

const FLOOR_NAMES: Record<CurationFloor, [string, string]> = { GF: ['Ground', 'الأرضي'], '01': ['First', 'الأول'], '02': ['Second', 'الثاني'] };
const CATEGORY: Record<CurationCategory, [string, string]> = { laboratory: ['Labs', 'مختبرات'], restroom: ['Toilets', 'دورات المياه'], office: ['Offices', 'مكاتب'], circulation: ['Corridors', 'ممرات'], service: ['Services', 'خدمات'], other: ['Other', 'أخرى'] };
type Choice = 'follow' | RoomOverride;
const CHOICES: { value: Choice; en: string; ar: string }[] = [{ value: 'follow', en: 'By category', ar: 'حسب الفئة' }, { value: 'include', en: 'Include', ar: 'تضمين' }, { value: 'exclude', en: 'Leave out', ar: 'استبعاد' }];

/** The closed line's value: the ground floor's categories, and that there are changes room by room. */
export function steppingSummary(value: SteppingCuration, language: Language): string {
  const at = language === 'ar' ? 1 : 0;
  const names = CURATION_CATEGORIES.filter(category => value.GF.categories[category]).map(category => CATEGORY[category][at]);
  const own = CURATION_FLOORS.reduce((sum, floor) => sum + Object.keys(value[floor].overrides).length, 0);
  return [names.join(language === 'ar' ? '، ' : ', ') || (at ? 'لا فئات' : 'No categories'), ...(own ? [at ? `و${own} غرف مختارة` : `${own} chosen by room`] : [])].join(' · ');
}

export default function LowReachRoomsEditor({ value, rooms, onChange }: { value: SteppingCuration; rooms: Record<CurationFloor, CurationRoomInfo[]>; onChange: (next: SteppingCuration) => void }) {
  const { language, say } = useSay();
  const [floor, setFloor] = useState<CurationFloor>('GF');
  const [query, setQuery] = useState('');
  const floorRooms = rooms[floor]; const curation = value[floor];
  const counts = useMemo(() => categoryCounts(floorRooms), [floorRooms]);
  const stepped = useMemo(() => floorRooms.filter(room => isSteppable(room, curation)).length, [floorRooms, curation]);
  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return needle ? floorRooms.filter(room => [room.code, room.name.en, room.name.ar, room.category].some(text => text.toLowerCase().includes(needle))) : floorRooms;
  }, [floorRooms, query]);
  const update = (next: FloorCuration) => onChange({ ...value, [floor]: next });
  const setCategory = (category: CurationCategory, on: boolean) => update({ ...curation, categories: { ...curation.categories, [category]: on } });
  const setOverride = (id: string, choice: Choice) => {
    const overrides = { ...curation.overrides }; if (choice === 'follow') delete overrides[id]; else overrides[id] = choice;
    update({ ...curation, overrides });
  };

  return <div className="lrr" data-testid="lrr">
    <p className="st-help">{say('The rooms the Previous and Next buttons go through in Low reach mode. Search and the room list still show every room.', 'الغرف التي يمر بها زرا السابق والتالي في وضع الوصول المنخفض. يبقى البحث وقائمة الغرف كاملين.')}</p>
    <Segmented label={say('Floor', 'الطابق')} testid="lrr-floor" value={floor} options={CURATION_FLOORS.map(id => ({ value: id, label: say(...FLOOR_NAMES[id]) }))} onChange={id => { setFloor(id); setQuery(''); }} />
    <fieldset><legend>{say('Kinds of rooms', 'أنواع الغرف')}</legend>
      {CURATION_CATEGORIES.map(category => <label key={category} className="lrr-check">
        <input type="checkbox" checked={curation.categories[category]} data-testid={`lrr-cat-${category}`} onChange={event => setCategory(category, event.target.checked)} />
        <span>{say(...CATEGORY[category])} (<span data-testid={`lrr-count-${category}`}>{counts[category]}</span>)</span>
      </label>)}
    </fieldset>
    <p role="status" aria-live="polite" data-testid="lrr-summary">{say(`${stepped} rooms will be stepped on this floor`, `${stepped} غرفة سيتم التنقل بينها في هذا الطابق`)}</p>
    <div className="st-field"><label htmlFor="lrr-search">{say('Find a room', 'ابحث عن غرفة')}</label>
      <input id="lrr-search" type="search" value={query} onChange={event => setQuery(event.target.value)} data-testid="lrr-search" /></div>
    <ul className="lrr-rooms" data-testid="lrr-rooms">
      {shown.map(room => {
        const choice: Choice = curation.overrides[room.id] ?? 'follow'; const on = isSteppable(room, curation);
        const name = room.name[language] || room.name.en;
        return <li key={room.id} data-testid={`lrr-room-${room.id}`} data-stepped={on}>
          <span className="lrr-room-name"><b>{name}</b><small><bdi>{room.code}</bdi> · {on ? say('stepped', 'ضمن التنقل') : say('not stepped', 'خارج التنقل')}</small></span>
          <span role="radiogroup" aria-label={`${room.code} ${name}`} className="lrr-choices">
            {CHOICES.map(item => <label key={item.value}>
              <input type="radio" name={`lrr-${room.id}`} checked={choice === item.value} data-testid={`lrr-${room.id}-${item.value}`} onChange={() => setOverride(room.id, item.value)} />
              <span>{say(item.en, item.ar)}</span></label>)}
          </span>
        </li>;
      })}
      {shown.length === 0 && <li className="st-help">{say('No room matches.', 'لا توجد غرفة مطابقة.')}</li>}
    </ul>
  </div>;
}
