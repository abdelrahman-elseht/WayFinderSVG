'use client';
// Owns: the "Low reach rooms" section of the CMS kiosk settings (D037): floor tabs, category switches with room counts, a searchable room list
// with a 3-state control per room (follow category / include / exclude) and the live "N rooms will be stepped" line. Controlled: the panel
// owns the draft and the save/publish calls.
// Does not own: validation (lib/low-reach-curation.ts, enforced again by the store), persistence, or how the kiosk steps (WayfindingApp.tsx).
// This is kiosk curation only; it makes no claim about physical access or accessibility.
import { useMemo, useState } from 'react';
import { CURATION_CATEGORIES, CURATION_FLOORS, categoryCounts, isSteppable, type CurationCategory, type CurationFloor, type FloorCuration, type RoomOverride, type SteppingCuration } from '../../lib/low-reach-curation';
import type { CurationRoomInfo } from '../../lib/low-reach-room-ids';

const FLOOR_NAMES: Record<CurationFloor, string> = { GF: 'Ground floor', '01': 'First floor', '02': 'Second floor' };
const FLOOR_AR: Record<CurationFloor, string> = { GF: 'الطابق الأرضي', '01': 'الطابق الأول', '02': 'الطابق الثاني' };
const CATEGORY_AR: Record<CurationCategory, string> = { laboratory: 'مختبرات', restroom: 'دورات المياه', office: 'مكاتب', circulation: 'ممرات', service: 'خدمات', other: 'أخرى' };
type Choice = 'follow' | RoomOverride;
const CHOICES: { value: Choice; en: string; ar: string }[] = [{ value: 'follow', en: 'Follow category', ar: 'حسب الفئة' }, { value: 'include', en: 'Include', ar: 'تضمين' }, { value: 'exclude', en: 'Exclude', ar: 'استبعاد' }];

export default function LowReachRoomsEditor({ value, rooms, onChange }: { value: SteppingCuration; rooms: Record<CurationFloor, CurationRoomInfo[]>; onChange: (next: SteppingCuration) => void }) {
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

  return <section className="lrr" aria-labelledby="lrr-title" data-testid="lrr">
    <h3 id="lrr-title">Low reach rooms <span lang="ar" dir="rtl">غرف الوصول المنخفض</span></h3>
    <p className="lrr-help">Rooms the Previous and Next buttons step through in Low reach mode. Search and the room list stay complete; this only trims stepping.
      <span lang="ar" dir="rtl"> الغرف التي يتنقل بينها زرا السابق والتالي. البحث وقائمة الغرف تبقى كاملة.</span></p>
    <div role="group" aria-label="Floor / الطابق" className="lrr-tabs">
      {CURATION_FLOORS.map(id => <button key={id} type="button" aria-pressed={id === floor} data-testid={`lrr-floor-${id}`} onClick={() => { setFloor(id); setQuery(''); }}>{FLOOR_NAMES[id]} ({id}) <span lang="ar" dir="rtl">{FLOOR_AR[id]}</span></button>)}
    </div>
    <fieldset className="lrr-categories"><legend>Stepping categories <span lang="ar" dir="rtl">فئات التنقل</span></legend>
      {CURATION_CATEGORIES.map(category => <label key={category}>
        <input type="checkbox" checked={curation.categories[category]} data-testid={`lrr-cat-${category}`} onChange={event => setCategory(category, event.target.checked)} />
        <span>{category} <span lang="ar" dir="rtl">{CATEGORY_AR[category]}</span> <b data-testid={`lrr-count-${category}`}>{counts[category]}</b></span>
      </label>)}
    </fieldset>
    <p role="status" aria-live="polite" className="lrr-summary" data-testid="lrr-summary"><strong>{stepped}</strong> rooms will be stepped on this floor <span lang="ar" dir="rtl">({stepped} غرفة سيتم التنقل بينها في هذا الطابق)</span></p>
    <div className="lrr-search"><label htmlFor="lrr-search">Find a room <span lang="ar" dir="rtl">ابحث عن غرفة</span></label>
      <input id="lrr-search" type="search" value={query} onChange={event => setQuery(event.target.value)} data-testid="lrr-search" /></div>
    <ul className="lrr-rooms" data-testid="lrr-rooms">
      {shown.map(room => {
        const choice: Choice = curation.overrides[room.id] ?? 'follow'; const on = isSteppable(room, curation);
        return <li key={room.id} data-testid={`lrr-room-${room.id}`} data-stepped={on}>
          <span className="lrr-room-name"><strong>{room.code}</strong> {room.name.en} <span lang="ar" dir="rtl">{room.name.ar}</span> <small>{room.category} · {on ? 'stepped' : 'not stepped'} <span lang="ar" dir="rtl">· {on ? 'ضمن التنقل' : 'خارج التنقل'}</span></small></span>
          <span role="radiogroup" aria-label={`${room.code} ${room.name.en}`} className="lrr-choices">
            {CHOICES.map(item => <label key={item.value}>
              <input type="radio" name={`lrr-${room.id}`} checked={choice === item.value} data-testid={`lrr-${room.id}-${item.value}`} onChange={() => setOverride(room.id, item.value)} />
              <span>{item.en} <span lang="ar" dir="rtl">{item.ar}</span></span></label>)}
          </span>
        </li>;
      })}
      {shown.length === 0 && <li className="lrr-empty">No room matches. <span lang="ar" dir="rtl">لا توجد غرفة مطابقة.</span></li>}
    </ul>
  </section>;
}
